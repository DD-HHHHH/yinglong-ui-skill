"""Recover the actual gradient glyph outlines referenced by the Drafts non-vector nodes."""
from pathlib import Path
import base64,gzip,json,sys
import knowledge as kb

def build(folder):
    g={r["id"]:r for r,h in kb.stream("yinglong/Drafts/layers/108730-195846.jsonl.gz")}
    wanted={}
    def add(i):
        r=g[i]
        if r["type"] in ("ELLIPSE","ROUNDED_RECTANGLE","REGULAR_POLYGON") and not r.get("paths"):
            for f in r.get("fillGeometry",[]):wanted.setdefault(f["commandsBlob"],[]).append(i)
        for child in r["children"]:add(child)
    for i in ("108847:53505","108847:53540"):add(i)
    result={}
    # All of these unchanged nodes retain original partition indices.
    with gzip.open(folder/"blobs.jsonl.gz","rb") as f:
        for row in f:
            n=json.loads(row)
            if n["index"] in wanted:
                for i in wanted[n["index"]]:
                    result[i]=[n["index"],n["record"]["bytes"]["$base64"]]
    if set(result)!={j for t in wanted.values() for j in t}:raise ValueError("incomplete glyphs")
    return result

if __name__=="__main__":
    result=build(Path(sys.argv[1]))
    (kb.ROOT/"knowledge/mining-glyphs.json").write_text(kb.js(result)+"\n",encoding="utf8",newline="\n")
    print(list(result))

