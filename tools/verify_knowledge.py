"""Cross-check repository evidence and derive a compact business frame index."""
from knowledge import *
import tarfile
import xml.etree.ElementTree as ET

KB=ROOT/"knowledge"

def packed(name):
    with gzip.open(KB/(name+".json.gz")) as f:
        return json.load(f)

def check(c):
    meta=read("knowledge/catalog.json")
    results={}
    samples=[]
    names=collections.defaultdict(list)
    signatures=collections.defaultdict(list)
    expected=set()
    delta, parts = revision()
    assert meta["deltaSha256"] == delta["sha256"]
    assert c.execute("SELECT sha FROM identity").fetchone()[0] == delta["sha256"]
    for ns, receipt in delta["sources"].items():
        assert receipt["current"]["records"] == meta["counts"][ns]
        pairs = {i for file, part in parts.items() if file.startswith(SOURCES[ns]+"/") for i in part["remove"]}
        assert pairs == {i for i, in c.execute("SELECT id FROM archived WHERE ns=?", (ns,))}
        assert len(pairs) == receipt["nodes"]["missing"]
        for h, info in receipt["assets"].items():
            if info.get("path"):
                p = ROOT / info["path"]
                assert p.stat().st_size == info["bytes"] and digest(p.read_bytes()) == info["sha256"]
                assert info["scope"] == "owner-authorized-publication" and info["nodes"]
                for i in info["nodes"]:
                    assert c.execute("SELECT 1 FROM edge WHERE ns=? AND id=? AND relation='image' AND target=?", (ns,i,h)).fetchone()
            else:
                assert info["scope"] == "local-only" and h not in IMAGES[ns]
    def sql(q):
        return [list(x) for x in c.execute(q)]
    actual=sql("SELECT ns,count(*),sum(title=''),sum(variant),sum(hasInteraction) FROM resource GROUP BY ns")
    assert dict((x[0],x[1]) for x in actual)==meta["counts"]
    for ns in SOURCES:
        for part in meta[ns]:
            file=part["file"]; page=part["page"]
            assert digest((ROOT/file).read_bytes())==part["sha256"],file
            index={i:(t,h) for i,t,h in c.execute("SELECT id,title,sha FROM resource WHERE ns=? AND page=? AND sha IS NOT NULL",(ns,page))}
            assert len(index)==part["rows"]
            graph={}
            for n,h in stream(file):
                i=n["id"]
                assert index.pop(i)==(n.get("name",""),h),(file,i)
                parent=gid(n.get("parentIndex",{}).get("guid"))
                kind=role(n)
                if ns=="drafts" and page!="0:2":
                    graph[i]=n
                if kind in ("COMPONENT","COMPONENT_SET","CANVAS") or (ns=="drafts" and kind=="FRAME" and parent==page):
                    expected.add(ns+"/"+page.replace(":","-")+"/"+i.replace(":","-")+".md")
                    names[kind,n.get("name","")].append([ns,i,page,parent,bool(n.get("variantPropSpecs"))])
            assert not index
            for i,n in graph.items():
                if role(n)!="FRAME" or gid(n.get("parentIndex",{}).get("guid"))!=page:continue
                counts=collections.Counter();links=collections.Counter();refs=set();events=[];assets=set()
                def visit(key):
                    r=graph[key]
                    counts[role(r)]+=1
                    if role(r)=="INSTANCE" and master(r):links[master(r)]+=1
                    refs.update(v for v in styles(r,ns).values() if v)
                    if r.get("prototypeInteractions"):events.append([key,destinations(r)])
                    assets.update(images(r))
                    # Exact equivalence except identity, edit metadata and absolute placement of the board.
                    normalized={k:v for k,v in r.items() if k not in ("id","guid","parentIndex","children","editInfo")}
                    if key==i:normalized.pop("transform",None)
                    return digest(js([normalized,[visit(ch) for ch in r["children"]]]).encode())
                sig=visit(i)
                signatures[sig].append(i)
                samples.append(dict(page=page,id=i,title=n.get("name",""),previousTitle=delta["sources"][ns]["previousTitles"].get(i),
                    size=n.get("size"),nodes=sum(counts.values()),instances=counts["INSTANCE"],masters=links,styles=sorted(refs),actions=events,images=sorted(assets)))
    verify_layers(meta)
    results["relationships"]=relations()["summary"]
    for src,(target,page,basis,diff) in relations()["masters"].items():
        assert c.execute("SELECT 1 FROM resource WHERE ns='drafts' AND kind='COMPONENT' AND id=?",(src,)).fetchone()
        assert c.execute("SELECT 1 FROM resource WHERE ns='components' AND kind='COMPONENT' AND id=? AND page=?",(target,page)).fetchone()
    results["partitions"]={s:len(meta[s]) for s in SOURCES}
    results["sourceRows_emptyTitles_variants_interactions"]=actual
    results["instancesByMasterType"]=sql("""SELECT r.ns,p.kind,count(*) FROM resource r LEFT JOIN resource p ON p.ns=r.ns AND p.id=r.master
        WHERE r.kind='INSTANCE' AND r.sha IS NOT NULL GROUP BY r.ns,p.kind""")
    results["variantParents"]=sql("""SELECT r.ns,p.kind,count(*) FROM resource r LEFT JOIN resource p ON p.ns=r.ns AND p.id=r.parent
        WHERE r.variant=1 GROUP BY r.ns,p.kind""")
    results["references_total_missing"]=sql("""SELECT r.ns,r.relation,count(*),sum(p.id IS NULL) FROM edge r LEFT JOIN resource p ON p.ns=r.ns AND p.id=r.target
        WHERE r.relation!='image' GROUP BY r.ns,r.relation""")
    results["documents"]=len(expected)
    with tarfile.open(KB/"entries.tar.gz","r|gz") as tar:
        for item in tar:expected.remove(item.name)
    assert not expected
    for s,h in c.execute("select distinct ns,target from edge where relation='image'"):
        assert h in IMAGES[s] or delta["sources"][s]["assets"].get(h,{}).get("scope")=="local-only",(s,h)
    assets=packed("assets")
    files=set()
    for h,paths in assets.items():
        for path in paths:
            p=ROOT/path
            assert path not in files and digest(p.read_bytes())==h,path
            if p.suffix==".svg":ET.parse(p)
            files.add(path)
    assert {v for rows in IMAGES.values() for v in rows.values()}|{p.relative_to(ROOT).as_posix() for p in (ROOT/"yinglong").rglob("*.svg")}==files
    results["assets"]={"paths":len(files),"unique":len(assets)}
    for table in ("observations","definitions"):
        rows=packed(table)["values"]
        for row in rows:
            key=row[1] if table=="definitions" else row[-1]
            assert c.execute("select 1 from resource where ns=? and id=?",(row[0],key)).fetchone()
        results[table]=len(rows)
    groups=collections.Counter()
    for (kind,title),items in names.items():
        if len(items)<2:continue
        if len({(i[0],i[2]) for i in items})>1:reason="different-context"
        elif all(i[-1] for i in items):reason="variant-candidates"
        else:reason="inspect-subtrees"
        groups[kind+" / "+reason]+=1
    results["sameTitleGroups"]=groups
    results["businessFrames"]=len(samples)
    results["equivalentFrameGroups"]=[ids for ids in signatures.values() if len(ids)>1]
    results["deltaRows"]=sum(len(p["write"]) for p in parts.values())
    results["newIDs"]=sum(len(p["added"]) for p in parts.values())
    results["archivedIDs"]=sum(len(p["remove"]) for p in parts.values())
    results["changedIDs"]=results["deltaRows"]-results["newIDs"]
    results["deltaMedia"]=dict(collections.Counter("thumbnail" if i.get("thumbnailOf") else i["scope"]
        for source in delta["sources"].values() for i in source["assets"].values()))
    results["maskedTextNodes"]=sum(len(item["redacted"]) for item in delta["sources"].values())
    results["unresolvedInstanceMasters"]=sql("""SELECT r.ns,r.master,count(*) FROM resource r LEFT JOIN resource p ON p.ns=r.ns AND p.id=r.master
        WHERE r.kind='INSTANCE' AND p.id IS NULL GROUP BY r.ns,r.master ORDER BY r.ns,r.master""")
    return results,samples

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--publish",action="store_true")
    p.add_argument("--db",type=Path,default=DEFAULT)
    args=p.parse_args()
    with contextlib.closing(sqlite3.connect(args.db.resolve().as_uri()+"?mode=ro",uri=True)) as c:
        report,samples=check(c)
    if args.publish:
        from publish_knowledge import compressed
        compressed(KB/"samples.json.gz",js(samples))
        (KB/"coverage.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf8")
    else:
        assert read("knowledge/coverage.json")==report and packed("samples")==samples
    print(js(report))
