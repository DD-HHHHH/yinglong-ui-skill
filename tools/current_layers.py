"""Read the source partitions and the compact, version-checked Figma revision."""
from functools import lru_cache
from pathlib import Path
import gzip
import hashlib
import json

ROOT = Path(__file__).resolve().parents[1]
DIRECTORIES = {"drafts": "yinglong/Drafts", "components": "yinglong/源组件库"}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def read(file):
    return json.loads((ROOT / file).read_text("utf-8-sig"))


def base_parts():
    for ns, folder in DIRECTORIES.items():
        for page in [*read(folder + "/pages.json"), "root"]:
            yield ns, page.replace("-", ":"), folder + "/layers/" + page + ".jsonl.gz"


@lru_cache(maxsize=1)
def revision():
    meta = read("knowledge/updates.json")
    compressed = (ROOT / meta["path"]).read_bytes()
    if sha(compressed) != meta["sha256"]:
        raise ValueError("invalid design delta checksum")
    delta = json.loads(gzip.decompress(compressed))
    for part in delta.values():
        part["remove"] = frozenset(part["remove"])
    return meta, delta


def base_records(file):
    with gzip.open(ROOT / file, "rb") as src:
        for raw in src:
            yield json.loads(raw, parse_constant=lambda _: None), sha(raw.rstrip(b"\r\n"))


def encoded(row):
    return json.dumps(row, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()


def stream(file, snapshot=False, archived=None):
    part = None if snapshot else revision()[1].get(file)
    if not part:
        yield from base_records(file)
        return
    if sha((ROOT / file).read_bytes()) != part["base"]:
        raise ValueError("different baseline for " + file)
    writes = dict(part["write"])
    children = dict(part["children"])
    removed = set(part["remove"])
    for row, previous in base_records(file):
        i = row["id"]
        if i in removed:
            if archived:
                archived(row, previous)
            removed.remove(i)
            continue
        if i not in writes and i not in children:
            yield row, previous
            continue
        current = writes.pop(i, row)
        if i in children:
            current = dict(current, children=children.pop(i))
        yield current, sha(encoded(current))
    if removed or children or set(writes) != set(part["added"]):
        raise ValueError("revision does not match baseline IDs for " + file)
    for row in writes.values():
        yield row, sha(encoded(row))

