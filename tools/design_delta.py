"""Build a reviewed revision over the original gzip partitions from two full Kiwi decodes.

Private input layout: baseline/{drafts,components}, live/{drafts,components} and
live/{drafts,components}.fig. Run in a private workspace. Review before publishing.
"""
from collections import defaultdict, Counter
from pathlib import Path
import argparse
import base64
import gzip
import json
import math
import re
import zipfile

from compare_designs import compare, rows, load
from current_layers import ROOT, base_parts, base_records, encoded, sha, read

OMIT = {"editInfo", "derivedTextData", "pluginData", "pluginRelaunchData", "annotations",
        "userId", "userID", "thumbHash", "handoffStatusMap"}
RESTRICTED = re.compile(r"[A-Za-z]{2,}\.[A-Z]{2,}\b|(?:MIN|DR)-\d{4}-\d{3}\b|"
                        r"[\w.+-]+@[\w.-]+\.\w+|(?<!\d)1[3-9]\d{9}(?!\d)")


def guid(x):
    return str(x["sessionID"]) + ":" + str(x["localID"]) if x else None


def parent(r):
    return guid(r.get("parentIndex", {}).get("guid"))


def clean(obj, hidden, key=""):
    if isinstance(obj, dict):
        if "$base64" in obj:
            if key != "hash":
                raise ValueError("unreviewed binary field " + key)
            return base64.b64decode(obj["$base64"], validate=True).hex()
        return {k: clean(v, hidden, k) for k, v in obj.items() if k not in OMIT}
    if isinstance(obj, list):
        return [clean(v, hidden, key) for v in obj]
    if isinstance(obj, str) and key in {"name", "characters", "textValue", "description"}:
        if RESTRICTED.search(obj):
            hidden.add(key)
            return ""
    if isinstance(obj, float) and not math.isfinite(obj):
        return None
    return obj


def geometry(r, blobs):
    result = {}
    for field, kind in (("fillGeometry", "fill"), ("strokeGeometry", "stroke")):
        for path in r.get(field, []):
            index = path.get("commandsBlob")
            if isinstance(index, int):
                result.setdefault(kind, []).append(dict(blobIndex=index, commandsBlob=blobs[index].hex(),
                                                          windingRule=path.get("windingRule")))
    if result:
        r["paths"] = result


def media(folder, ns, rights, writes, out):
    old, new = [{i["path"]: i for i in load(folder / stage / ns, "images")}
                for stage in ("baseline", "live")]
    if any(old[k]["sha256"] != new[k]["sha256"] for k in old.keys() & new.keys()):
        raise ValueError("same resource key with different bytes")
    assets = {}
    originals = defaultdict(list)
    thumbs = {}
    for i, r in writes.items():
        for field in ("fillPaints", "strokePaints"):
            for layer in r.get(field, []):
                if layer.get("image"):
                    h = layer["image"]["hash"]
                    originals[h].append(i)
                    if layer.get("imageThumbnail"):
                        thumbs[layer["imageThumbnail"]["hash"]] = h
    archive = folder / "live" / (ns + ".fig")
    with zipfile.ZipFile(archive) as z:
        if z.testzip() is not None:
            raise ValueError("corrupt Figma archive")
        for name, item in new.items():
            if sha(z.read(name)) != item["sha256"]:
                raise ValueError("embedded image differs from decode")
        for name in sorted(new.keys() - old.keys()):
            h = name.split("/")[-1]
            item = new[name]
            if not re.fullmatch("[0-9a-f]{40}", h):
                raise ValueError("unexpected image key")
            info = {"sha256": item["sha256"], "bytes": item["size"], "scope": "local-only"}
            if h in thumbs:
                info.update(thumbnailOf=thumbs[h])
            else:
                info.update(nodes=originals[h])
            if rights.get(h):
                data = z.read(name)
                if (rights[h] != sha(data) or h in thumbs or not originals[h] or
                        not data.startswith(b"\x89PNG\r\n\x1a\n")):
                    raise ValueError("publication approval mismatch")
                p = out / "images" / (h + ".png")
                p.parent.mkdir(parents=True, exist_ok=True)
                if p.exists() and sha(p.read_bytes()) != rights[h]:
                    raise ValueError("refusing to overwrite a different asset")
                if not p.exists():
                    p.write_bytes(data)
                info.update(path="knowledge/images/" + p.name, scope="owner-authorized-publication")
            assets[h] = info
    return dict(assets=assets, historicalOnly=sorted(n.split("/")[-1] for n in old.keys()-new.keys()),
                archiveBytes=archive.stat().st_size, archiveSha256=sha(archive.read_bytes()),
                verifiedImages=len(new))


def build(folder, ns, rights, out, reuse=False):
    before, after = folder / "baseline" / ns, folder / "live" / ns
    receipt = folder / ("compare-" + ns + ".json")
    changes = folder / ("changes-" + ns + ".json")
    if not reuse:
        receipt.write_bytes(encoded(compare(before, after, changes)))
    report = json.loads(receipt.read_text("utf-8-sig"))
    baseline = read("knowledge/sources.json")[ns]
    for stage, path in (("baseline", before), ("current", after)):
        if (report[stage]["originSha256"] != baseline["originSha256"] or
                report[stage]["canvasSHA256"] != load(path, "summary")["sourceCanvasSha256"] or
                sha(load(path, "message-other")["originFileKey"].encode()) != baseline["originSha256"]):
            raise ValueError("stale comparison")
    if baseline["canvasSHA256"] != report["baseline"]["canvasSHA256"]:
        raise ValueError("wrong baseline")
    diff = json.loads(changes.read_text("utf-8-sig"))
    if any(len(v) != report["nodes"][k] for k, v in diff.items()):
        raise ValueError("incomplete change list")
    add = set(diff["added"])
    gone = set(diff["missing"])
    changes = dict(diff["changed"])
    touched = add | changes.keys()
    pages = {p: file for scope, p, file in base_parts() if scope == ns}
    parent_map = {}
    children = defaultdict(list)
    writes = {}
    redactions = {}
    blobs = [base64.b64decode(b["record"]["bytes"]["$base64"], validate=True) for b in rows(after, "blobs")]
    vector_blobs = {}
    for row in rows(after, "nodes"):
        r, i = row["record"], row["id"]
        if i in parent_map or i != guid(r["guid"]):
            raise ValueError("invalid node identity")
        p = parent(r)
        parent_map[i] = p
        if p:
            children[p].append((r["parentIndex"]["position"], i))
        if r["type"] == "CANVAS" and i not in pages:
            raise ValueError("new canvas requires a new base partition: " + i)
        if i in touched:
            hidden = set()
            current = clean(r, hidden)
            geometry(current, blobs)
            index = current.get("vectorData", {}).get("vectorNetworkBlob")
            if type(index) is int:
                vector_blobs[str(index)] = base64.b64encode(blobs[index]).decode("ascii")
            if hidden:
                redactions[i] = sorted(hidden)
            writes[i] = dict(id=i, **current)
    if set(writes) != touched or len(parent_map) != report["current"]["records"]:
        raise ValueError("revision coverage mismatch")

    def page_of(i):
        seen = set()
        while i not in pages:
            if i in seen:
                raise ValueError("cycle")
            seen.add(i)
            i = parent_map[i]
            if not i:
                return "root"
        return i

    def child_ids(i):
        return [v for position, v in sorted(children.get(i, ()), key=lambda pair: pair[0])]

    for i, r in writes.items():
        r["children"] = child_ids(i)
    parts = {}
    previous = {}
    baseline_ids = set()
    for page, file in pages.items():
        removed, siblings, updates = [], {}, {}
        for old, _ in base_records(file):
            i = old["id"]
            baseline_ids.add(i)
            if i in gone:
                removed.append(i)
                continue
            if i not in parent_map or page_of(i) != page:
                raise ValueError("unhandled cross-canvas move: " + i)
            if i in changes:
                if "name" in changes[i]:
                    previous[i] = old.get("name", "") if not RESTRICTED.search(old.get("name", "")) else None
                updates[i] = writes[i]
            elif page != "root" and old.get("children", []) != child_ids(i):
                siblings[i] = child_ids(i)
        added = [i for i in diff["added"] if page_of(i) == page]
        updates.update((i, writes[i]) for i in added)
        if removed or updates or siblings:
            parts[file] = dict(base=sha((ROOT / file).read_bytes()), remove=removed, added=added,
                               write=updates, children=siblings)
    if baseline_ids - parent_map.keys() != gone or parent_map.keys() - baseline_ids != add:
        raise ValueError("baseline ID set mismatch")
    report.update(previousTitles=previous, redacted=redactions, fieldsChanged=changes,
                  sourceName=load(after, "summary")["sourceName"],
                  **media(folder, ns, rights, writes, out))
    if vector_blobs:
        parts[next(iter(parts))]["vectorNetworkBlobs"] = vector_blobs
    return report, parts


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("folder", type=Path)
    cli.add_argument("--rights", type=Path, help="private reviewed Figma image hash to SHA256 allowlist")
    cli.add_argument("--date", required=True)
    cli.add_argument("--reuse-comparison", action="store_true")
    cli.add_argument("--out", type=Path, default=ROOT / "knowledge")
    args = cli.parse_args()
    out = args.out
    out.mkdir(parents=True, exist_ok=True)
    rights = json.loads(args.rights.read_text("utf-8-sig")) if args.rights else {}
    meta = {"date": args.date, "path": "knowledge/delta.json.gz", "omitted": sorted(OMIT), "sources": {}}
    delta = {}
    for ns in ("components", "drafts"):
        value, parts = build(args.folder, ns, rights, out, args.reuse_comparison)
        delta.update(parts)
        meta["sources"][ns] = value
        print(ns, value["current"]["records"], "partitions", len(parts), "redactions", len(value["redacted"]),
              "child lists", sum(len(p["children"]) for p in parts.values()), flush=True)
    if set(rights) != {h for s in meta["sources"].values() for h, v in s["assets"].items() if v.get("path")}:
        raise ValueError("unverified permissions")
    data = gzip.compress(encoded(delta), compresslevel=9, mtime=0)
    meta["sha256"] = sha(data)
    (out / "delta.json.gz").write_bytes(data)
    (out / "updates.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf8", newline="\n")


if __name__ == "__main__":
    main()

