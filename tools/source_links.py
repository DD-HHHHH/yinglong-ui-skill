"""Resolve Figma publication identities and style references, without title-based joins."""
import argparse
from current_layers import stream, revision
import collections
import functools
import gzip
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PORTABLE = ROOT / "knowledge/relations.json.gz"


def sha(data):
    return hashlib.sha256(data).hexdigest()


@functools.lru_cache(maxsize=8192)
def fingerprint(key):
    return sha(key.encode()) if key else None


def load(file):
    return json.loads(file.read_text("utf-8-sig"))


def guid(value):
    if isinstance(value, dict) and "sessionID" in value and "localID" in value:
        return str(value["sessionID"]) + ":" + str(value["localID"])


def symbol(r, page):
    return dict(page=page, title=r.get("name"), size=r.get("size"),
                key=r.get("componentKey"), library=r.get("sourceLibraryKey"),
                published=guid(r.get("publishID")), version=r.get("sharedSymbolVersion"),
                release=r.get("publishedVersion"), hidden=bool(r.get("isSoftDeleted"))
                or r.get("phase") == "REMOVED" or r.get("visible") is False)


def differences(local, target, version):
    result = []
    if not local["version"] or not version:
        result.append("unknown-version")
    elif local["version"] != version:
        result.append("version")
    for field in ("title", "size"):
        if not local[field] or local[field] != target[field]:
            result.append(field)
    if target["hidden"] or local["hidden"]:
        result.append("hidden")
    return result


def link(local, definitions, shared, origin):
    """A copy in an internal canvas does not outrank its published source."""
    if local["library"] and fingerprint(local["library"]) == origin:
        target = definitions.get(local["published"])
        if target:
            return [local["published"], target["page"], "published",
                    differences(local, target, target["release"])]
        return None
    if not (local["key"] and local["published"] and local["library"]):
        return None
    peers = [i for i in shared.get(local["key"], ())
             if definitions[i]["library"] == local["library"]
             and definitions[i]["published"] == local["published"]]
    if len(peers) != 1:
        return None
    i = peers[0]
    return [i, definitions[i]["page"], "shared-copy",
            differences(local, definitions[i], definitions[i]["version"])]


def resolve_style(candidates, version):
    exact = [i for i, v in candidates if v and v == version]
    if len(exact) == 1:
        return {"target": exact[0], "status": "key-version"}
    if not candidates:
        return {"target": None, "status": "missing"}
    return {"target": None, "status": "ambiguous" if len(exact) > 1 or
            (not version and len(candidates) > 1) else "version-unconfirmed",
            "candidates": [i for i, _ in candidates]}


def collect(parts, sources):
    symbols = {"drafts": {}, "components": {}}
    styles = {ns: collections.defaultdict(list) for ns in symbols}
    refs = {ns: collections.Counter() for ns in symbols}
    hashes = {}
    for ns, page, file in parts:
        hashes[file] = sha((ROOT / file).read_bytes())
        for r, _ in stream(file):
            if r["type"] == "SYMBOL":
                symbols[ns][r["id"]] = symbol(r, page)
            if r.get("styleType") and r.get("key"):
                styles[ns][fingerprint(r["key"])].append([r["id"], r.get("version")])
            for k, value in r.items():
                if k.startswith("styleId") and isinstance(value, dict) and value.get("assetRef"):
                    ref = value["assetRef"]
                    refs[ns][fingerprint(ref.get("key")), ref.get("version")] += 1
    definitions = symbols["components"]
    shared = collections.defaultdict(list)
    for i, r in definitions.items():
        if r["key"]:
            shared[r["key"]].append(i)
    origin = sources["components"]["originSha256"]
    masters = {}
    outcomes = collections.Counter()
    for i, local in symbols["drafts"].items():
        record = link(local, definitions, shared, origin)
        if record:
            masters[i] = record
            outcomes[record[2] + ("-difference" if record[3] else "-consistent")] += 1
        elif local["library"] and fingerprint(local["library"]) == origin:
            outcomes["publication-missing"] += 1
        else:
            outcomes["local-or-other-library"] += 1
    style_counts = {}
    for ns, versions in refs.items():
        counts = collections.Counter()
        for (key, version), n in versions.items():
            result = resolve_style(styles[ns].get(key, []), version)
            counts[result["status"]] += n
        style_counts[ns] = dict(counts)
    return {"layers": hashes, "deltaSha256": revision()[0]["sha256"], "origin": origin,
            "masterColumns": ["id", "page", "basis", "differences"],
            "masters": masters, "styles": styles,
            "summary": {"masters": dict(outcomes), "assetRefs": style_counts}}


@functools.lru_cache(maxsize=1)
def relations():
    with gzip.open(PORTABLE, "rb") as f:
        return json.load(f)


def style_links(ns, r):
    for name, value in r.items():
        if not name.startswith("styleId") or not isinstance(value, dict):
            continue
        asset = value.get("assetRef")
        if asset:
            key = fingerprint(asset.get("key"))
            candidates = relations()["styles"][ns].get(key, [])
            entry = resolve_style(candidates, asset.get("version"))
            entry["version"] = asset.get("version")
            yield name, entry
        else:
            yield name, {"target": guid(value.get("guid", value)), "status": "guid"}


def master_links(ns, master_ids):
    if ns != "drafts":
        return {}
    data = relations()
    return {i: dict(zip(data["masterColumns"], data["masters"][i]))
            for i in sorted(master_ids) if i in data["masters"]}


def verify_layers(meta):
    current = {p["file"]: p["sha256"] for ns in ("components", "drafts") for p in meta[ns]}
    if current != relations()["layers"] or revision()[0]["sha256"] != relations()["deltaSha256"]:
        raise ValueError("stale relationships, refresh with python tools/source_links.py --publish")


if __name__ == "__main__":
    from knowledge import paths, js
    from publish_knowledge import compressed
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--publish", action="store_true")
    cli.add_argument("--decoded", type=Path, help="verify origins against the private full decodes")
    opt = cli.parse_args()
    sources = load(ROOT / "knowledge/sources.json")
    if opt.decoded:
        for ns, source in sources.items():
            path = opt.decoded / ns
            if (fingerprint(load(path / "message-other.json")["originFileKey"]) != source["originSha256"]
                    or load(path / "summary.json")["sourceCanvasSha256"] != source["canvasSHA256"]):
                raise ValueError("source identity mismatch: " + ns)
    result = collect(paths(), sources)
    if opt.publish:
        compressed(PORTABLE, js(result))
    elif result != relations():
        raise ValueError("portable relationship data changed")
    print(js(result["summary"]))
