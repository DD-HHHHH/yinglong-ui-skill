"""Audit every current node against the full local .fig decode, without exporting user strings."""
import argparse
from collections import Counter
from pathlib import Path
import json
import zipfile

from current_layers import base_parts, revision, sha, stream
from compare_designs import rows, load
from design_delta import parent, guid, clean


def normalize(x):
    if isinstance(x,float) and x.is_integer():
        return int(x)
    if isinstance(x,dict):
        return {k:normalize(v) for k,v in x.items()}
    if isinstance(x,(tuple,list)):
        return [normalize(v) for v in x]
    return x


def identity(r):
    data = (r.get("name", ""), r["type"], parent(r), r.get("parentIndex", {}).get("position"),
            guid(r.get("symbolData", {}).get("symbolID")), r.get("isStateGroup"),
            r.get("variantPropSpecs"), r.get("componentPropDefs"), r.get("prototypeInteractions"))
    return sha(json.dumps(normalize(data), sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode())


def inspect(folder, ns):
    source = revision()[0]["sources"][ns]
    expected = source["current"]
    if expected["canvasSHA256"] != load(folder/ns, "summary")["sourceCanvasSha256"]:
        raise ValueError("unexpected source")
    fig = folder / (ns + ".fig")
    if sha(fig.read_bytes()) != source["archiveSha256"]:
        raise ValueError("unexpected file")
    counts = Counter()
    with zipfile.ZipFile(fig) as z:
        for item in load(folder/ns, "images"):
            if sha(z.read(item["path"])) != item["sha256"]:
                raise ValueError("image hash mismatch")
            counts["images"] += 1
    nodes = {}
    for entry in rows(folder/ns, "nodes"):
        i, r = entry["id"], entry["record"]
        if i in nodes or guid(r["guid"]) != i:
            raise ValueError("invalid original node: " + i)
        if i in source["redacted"]:
            hidden = set()
            r = clean(r, hidden)
            if sorted(hidden) != source["redacted"][i]:
                raise ValueError("inconsistent redaction: " + i)
            counts["maskedNodes"] += 1
        nodes[i] = identity(r)
        counts["originalTitles"] += bool(entry["record"].get("name"))
    for scope, page, file in base_parts():
        if ns != scope:
            continue
        children = {}
        positions = {}
        for r, _ in stream(file):
            i = r["id"]
            if i != guid(r["guid"]) or nodes.pop(i) != identity(r):
                raise ValueError("identity, title, parent, variant or interaction mismatch: " + ns + "/" + i)
            if page != "root":
                children[i] = r.get("children", [])
                if i != page:
                    positions[i] = (parent(r), r["parentIndex"]["position"])
            counts["currentNodes"] += 1
            counts["searchableTitles"] += bool(r.get("name"))
        if page == "root":
            continue
        seen = set()
        stack = [page]
        while stack:
            i = stack.pop()
            if i in seen:
                raise ValueError("duplicate or cycle")
            seen.add(i)
            order = [positions[ch] for ch in children[i]]
            if order != sorted(order) or any(p != i for p, _ in order):
                raise ValueError("incorrect parent or sibling order: " + i)
            stack.extend(children[i])
        if seen != set(children):
            raise ValueError("disconnected page: " + page)
        counts["canvases"] += 1
    if nodes or any(counts[k] != expected[field] for k, field in (
            ("currentNodes","records"), ("canvases","canvases"), ("images","images"))):
        raise ValueError("coverage mismatch")
    return dict(counts)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("folder", type=Path)
    cli.add_argument("--out", type=Path)
    args = cli.parse_args()
    result = {}
    for ns in ("components","drafts"):
        result[ns] = inspect(args.folder, ns)
        print(ns, result[ns], flush=True)
    if args.out:
        args.out.write_text(json.dumps(result, indent=2) + "\n", encoding="utf8")

