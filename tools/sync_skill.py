"""Resolve one complete Yinglong snapshot per task. No in-place updates."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from urllib.parse import quote
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
REPO = "DD-HHHHH/yinglong-ui-skill"
API = "https://api.github.com/repos/" + REPO
RULES = ".agents/skills/yinglong-ui-design/SKILL.md"
REQUIRED = ("SKILL.md", RULES, "tools/setup_skill.py", "tools/one_shot.py",
            "knowledge/catalog.json", "package-lock.json", "tools/sync_skill.py")
CACHE = Path.home() / ".cache" / "yinglong-ui" / hashlib.sha256(os.fsencode(ROOT)).hexdigest()[:16]


def valid(sha):
    if not isinstance(sha, str) or not re.fullmatch("[0-9a-f]{40}", sha):
        raise ValueError("invalid GitHub revision")
    return sha


def get_json(path):
    req = Request(API + path, headers={"User-Agent": "yinglong-ui-sync", "Cache-Control": "no-cache"})
    with urlopen(req, timeout=12) as response:
        return json.load(response)


def manifest(tree):
    obj = get_json("/git/trees/" + valid(tree) + "?recursive=1")
    if obj.get("truncated") is not False or obj["sha"] != tree:
        raise ValueError("incomplete repository tree")
    files = {}
    seen = set()
    for entry in obj["tree"]:
        name = entry["path"]
        parts = name.split("/")
        if (any(c in name for c in "\\:\x00") or any(
            p in ("", ".", "..") or p.rstrip(" .") != p or
            p.lower() in (".git", ".private", "node_modules") or
            re.fullmatch(r"(?i)(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?", p)
            for p in parts) or name.casefold() in seen):
            raise ValueError("unsupported repository path")
        seen.add(name.casefold())
        if entry["type"] == "tree":
            continue
        if entry["type"] != "blob" or entry["mode"] not in ("100644", "100755"):
            raise ValueError("unsupported repository object")
        files[name] = (valid(entry["sha"]), int(entry["size"]), entry["mode"])
    if any(p not in files for p in REQUIRED):
        raise ValueError("missing Skill files")
    return files


def matches(path, spec):
    digest, size, _ = spec
    if not path.is_file() or path.stat().st_size != size:
        return False
    h = hashlib.sha1(("blob %d\0" % size).encode(), usedforsecurity=False)
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest() == digest


def download(head, name, dest, size):
    url = "https://raw.githubusercontent.com/%s/%s/%s" % (REPO, valid(head), quote(name))
    with urlopen(url, timeout=90) as src, dest.open("xb") as out:
        left = size
        while True:
            block = src.read(min(left + 1, 1024 * 1024))
            if not block:
                break
            left -= len(block)
            if left < 0:
                raise ValueError("oversized download")
            out.write(block)


def prepare(root):
    task = [sys.executable, "tools/setup_skill.py", "--prepare"]
    result = subprocess.run(task, cwd=root, timeout=1200, stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT, env={**os.environ, "PYTHONUTF8":"1"})
    if result.returncode:
        sys.stderr.write(result.stdout.decode("utf8", "replace")[-1500:])
        raise RuntimeError("setup failed")


def ready(root):
    return all((root / name).is_file() for name in REQUIRED) and (
        root / ".private/knowledge.sqlite").is_file() and (root / "node_modules").is_dir()


def active():
    try:
        rev = valid((CACHE / "active").read_text().strip())
        location = CACHE / rev
        if ready(location):
            return location, rev
    except (OSError, ValueError):
        pass
    return ROOT, ""


def switch(rev):
    with tempfile.NamedTemporaryFile(mode="w", dir=CACHE, delete=False) as f:
        f.write(valid(rev))
    os.replace(f.name, CACHE / "active")


def sync(current, prior):
    info = get_json("/commits/main")
    head = valid(info["sha"])
    if head == prior and ready(current):
        return current, head, "current", 0
    target = CACHE / head
    if ready(target):
        switch(head)
        return target, head, "cached", 0
    files = manifest(info["commit"]["tree"]["sha"])
    count = 0
    with tempfile.TemporaryDirectory(dir=CACHE) as tmp:
        stage = Path(tmp) / "skill"
        for name, spec in files.items():
            dest = stage / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            for base in dict.fromkeys((current, ROOT)):
                src = base / name
                if src.resolve().is_relative_to(base.resolve()) and matches(src, spec):
                    shutil.copyfile(src, dest)
                    break
            else:
                download(head, name, dest, spec[1])
                count += 1
            if not matches(dest, spec):
                raise ValueError("file verification failed: " + name)
            if spec[2] == "100755":
                dest.chmod(0o755)
        prepare(stage)
        if not ready(stage):
            raise RuntimeError("setup incomplete")
        try:
            stage.rename(target)
        except OSError:
            if not ready(target):
                raise
    switch(head)
    return target, head, "updated", count


def resolve(mode="auto"):
    flag = CACHE / "enabled"
    if mode=="disable":
        flag.unlink(missing_ok=True)
    if mode=="enable":
        CACHE.mkdir(mode=0o700, parents=True, exist_ok=True)
        flag.touch()
    root, rev = active()
    enabled = flag.is_file()
    reason = None
    count = 0
    status = "offline" if mode=="offline" else "pinned"
    if mode=="local":
        root, rev, status = ROOT, "", "local"
    elif enabled and mode!="offline":
        try:
            root, rev, status, count = sync(root, rev)
        except Exception as e:
            status, reason = "fallback", str(e)[:240]
    return dict(root=str(root), rules=str(root/RULES), revision=rev or None, status=status,
                auto_update=enabled, downloaded=count, warning=reason)


if __name__ == "__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    flags=cli.add_mutually_exclusive_group()
    for name, help_text in (("enable","Trust main and prepare future versions automatically"),
                            ("disable","Pin the last working snapshot"),
                            ("offline","Skip network access for this task"),
                            ("local","Use the original directory for this task")):
        flags.add_argument("--"+name,action="store_const",const=name,dest="mode",help=help_text)
    print(json.dumps(resolve(cli.parse_args().mode or "auto"),ensure_ascii=True))
