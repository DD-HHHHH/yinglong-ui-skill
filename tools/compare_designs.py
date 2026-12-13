"""Compare two complete, private Kiwi decodes. No raw strings in the receipt."""
from pathlib import Path
from collections import Counter
import argparse
import base64
import gzip
import hashlib
import json
import sqlite3
import tempfile

BLOB_KEYS = {"commandsBlob", "vectorNetworkBlob", "sourceBlobRef", "dataBlob", "blobRef"}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def load(folder, name):
    return json.loads((folder / (name + ".json")).read_text("utf-8-sig"))


def rows(folder, name):
    with gzip.open(folder / (name + ".jsonl.gz")) as src:
        for line in src:
            yield json.loads(line)


def blobs(folder):
    out = []
    for item in rows(folder, "blobs"):
        if item["index"] != len(out):
            raise ValueError("incomplete blob index")
        out.append(digest(base64.b64decode(item["record"]["bytes"]["$base64"], validate=True)))
    return out


def canonical(v, hashes):
    if isinstance(v, dict):
        return {key: {"sha256": hashes[value]} if key in BLOB_KEYS and
                type(value) is int and 0 <= value < len(hashes) else canonical(value, hashes)
                for key, value in v.items()}
    if isinstance(v, list):
        return [canonical(part, hashes) for part in v]
    return v


def encode(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()


def inspect(folder):
    report = load(folder, "summary")
    if (report["consumedBytes"] != report["decodedMessageBytes"] or report["duplicateNodeIds"]
            or report["missingParentIds"]):
        raise ValueError("incomplete decode")
    origin = load(folder, "message-other").get("originFileKey")
    if not origin:
        raise ValueError("no source identity")
    hashes = blobs(folder)
    images = {item["path"]: item["sha256"] for item in load(folder, "images")}
    if len(hashes) != report["blobCount"] or len(images) != report["embeddedImageCount"]:
        raise ValueError("missing assets")
    meta = {
        "canvasSHA256": report["sourceCanvasSha256"],
        "originSha256": digest(origin.encode()),
        "records": report["nodeRecords"], "canvases": report["pageCount"],
        "images": len(images), "blobs": len(hashes),
    }
    return meta, images, hashes


def compare(before, after, changes=None):
    meta, images, old_hashes = inspect(before)
    latest, other_images, new_hashes = inspect(after)
    if meta["originSha256"] != latest["originSha256"]:
        raise ValueError("different Figma documents")
    reordered = old_hashes != new_hashes
    fields = Counter()
    different = []
    added = []
    ids = set()
    with tempfile.TemporaryDirectory(dir=after.parent) as tmp:
        conn = sqlite3.connect(Path(tmp) / "records.sqlite")
        try:
            conn.execute("pragma journal_mode=OFF")
            conn.execute("CREATE TABLE baseline(id TEXT PRIMARY KEY, payload BLOB)")
            conn.executemany("INSERT INTO baseline VALUES(?,?)",
                             ((r["id"], encode(r["record"])) for r in rows(before, "nodes")))
            if conn.execute("SELECT count(*) FROM baseline").fetchone()[0] != meta["records"]:
                raise ValueError("unexpected baseline size")
            for r in rows(after, "nodes"):
                i = r["id"]
                if i in ids:
                    raise ValueError("duplicate ID")
                ids.add(i)
                row = conn.execute("SELECT payload FROM baseline WHERE id=?", (i,)).fetchone()
                if not row:
                    added.append(i)
                    continue
                new = r["record"]
                if not reordered and row[0] == encode(new):
                    continue
                old = json.loads(row[0])
                changed = []
                for k in sorted(old.keys() | new.keys()):
                    if (k not in old or k not in new or
                            encode(canonical(old[k], old_hashes)) != encode(canonical(new[k], new_hashes))):
                        changed.append(k)
                if changed:
                    fields.update(changed)
                    different.append([i, changed])
            missing = [i for i, in conn.execute("SELECT id FROM baseline ORDER BY id") if i not in ids]
        finally:
            conn.close()
    if len(ids) != latest["records"]:
        raise ValueError("unexpected current size")
    if changes:
        changes.write_text(json.dumps({"added": added, "missing": missing, "changed": different},
                                      ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    return {
        "baseline": meta, "current": latest,
        "nodes": {"added": len(added), "missing": len(missing), "changed": len(different),
                  "identical": len(ids) - len(added) - len(different), "fields": dict(fields)},
        "images": {"added": len(other_images.keys() - images.keys()),
                   "missing": len(images.keys() - other_images.keys()),
                   "changed": sum(other_images[i] != images[i] for i in images.keys() & other_images.keys())},
        "blobs": {"added": sum((Counter(new_hashes) - Counter(old_hashes)).values()),
                  "missing": sum((Counter(old_hashes) - Counter(new_hashes)).values())},
    }


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("before", type=Path)
    cli.add_argument("after", type=Path)
    cli.add_argument("--changes", type=Path)
    args = cli.parse_args()
    print(json.dumps(compare(args.before, args.after, args.changes), ensure_ascii=False, indent=2))


