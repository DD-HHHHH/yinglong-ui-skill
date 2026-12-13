"""Offline views over the canonical Yinglong gzip partitions. No Figma credentials."""
import contextlib, functools
import argparse, collections, gzip, hashlib, json, pathlib, re, sqlite3, sys, tempfile, os, zipfile
from pathlib import Path
from source_links import relations, master_links, style_links, verify_layers
from current_layers import base_parts as paths, stream, revision
from knowledge_directory import category as facet

ROOT = Path(__file__).resolve().parents[1]
SOURCES = {"drafts": "yinglong/Drafts", "components": "yinglong/源组件库"}
DEFAULT = ROOT/".private/knowledge.sqlite"
def read(p):
    return json.loads((ROOT/p).read_text("utf-8-sig"))
def js(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
def gid(g):
    return f"{g['sessionID']}:{g['localID']}" if isinstance(g,dict) and 'sessionID' in g and 'localID' in g else None
def parse(line):
    return json.loads(line, parse_constant=lambda _:None)
def digest(data):
    return hashlib.sha256(data).hexdigest()
def role(r):
    if r.get("isStateGroup"): return "COMPONENT_SET"
    return {"SYMBOL":"COMPONENT"}.get(r["type"],r["type"])
def master(r):
    return gid((r.get("symbolData") or {}).get("symbolID"))
def styles(r,ns):
    return {name:ref["target"] for name,ref in style_links(ns,r)}
def images(r):
    return sorted({i["image"]["hash"] for key in ("fillPaints","strokePaints") for i in r.get(key,[]) if i.get("image",{}).get("hash")})
def destinations(r):
    return [gid(a["transitionNodeID"]) for event in r.get("prototypeInteractions",[]) for a in event.get("actions",[]) if a.get("transitionNodeID")]
def group_state(name):
    return [s.strip() for s in name.split(",") if re.search(r"state|状态|禁用|disabled|选中|loading|悬停|焦点|激活|成功|错误|空状态",s,re.I)]
def resource(ns, page, file, r, h):
    hidden = r.get("visible") is False or r.get("isSoftDeleted") or r.get("phase") == "REMOVED"
    return (ns, r["id"], r.get("name", ""), role(r), gid(r.get("parentIndex", {}).get("guid")),
            page, master(r), file, h, int(bool(hidden)), int(bool(r.get("variantPropSpecs"))),
            int(bool(r.get("prototypeInteractions"))))


def overlay(c):
    meta, parts = revision()
    c.execute("CREATE TABLE revision(ns,id,previousTitle,version,PRIMARY KEY(ns,id))")
    for ns, page, file in paths():
        if file not in parts:
            continue
        source = meta["sources"][ns]
        entries = [(ns, i, source["previousTitles"].get(i), meta["date"])
                   for i in parts[file]["write"]]
        entries.extend((ns, i, None, "absent") for i in parts[file]["remove"])
        c.executemany("INSERT INTO revision VALUES(?,?,?,?)", entries)
    c.execute("CREATE TABLE identity(sha TEXT)")
    c.execute("INSERT INTO identity VALUES (?)", (meta["sha256"],))


def build(db):
    db.parent.mkdir(exist_ok=True,parents=True)
    schema=read("standards/figma-link-input.json")
    targets={x["node_id"]:x for x in schema["targets"]}
    report=collections.defaultdict(list)
    with tempfile.TemporaryDirectory(dir=db.parent) as tmp:
        tmpdb=Path(tmp)/"kb.sqlite"
        with contextlib.closing(sqlite3.connect(tmpdb)) as c:
            c.executescript("""
            PRAGMA journal_mode=OFF;
            PRAGMA user_version=2;
            CREATE TABLE resource(ns,id,title,kind,parent,page,master,source,sha,hidden,variant,hasInteraction,PRIMARY KEY(ns,id)) WITHOUT ROWID;
            CREATE TABLE archived AS SELECT * FROM resource WHERE 0;
            CREATE UNIQUE INDEX archive_identity ON archived(ns,id);
            CREATE TABLE canvas(ns,page,original,category,target,PRIMARY KEY(ns,page));
            CREATE TABLE edge(ns,id,relation,target);
            """)
            for ns,page,file in paths():
                root=None
                canvas=""
                n=0;found=[];counts=collections.Counter();ids=set();parents={};edges=[];links=set()
                def remember(r, h):
                    c.execute("INSERT INTO archived VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                              resource(ns, page, file, r, h))
                for r,h in stream(file, archived=remember):
                    if r["id"]==page or page=="root" and r.get("type")=="DOCUMENT":
                        root=r;canvas=r.get("name","")
                    i=r["id"];parent=gid(r.get("parentIndex",{}).get("guid"));kind=role(r)
                    assert i==gid(r["guid"]), (file,i)
                    if ns=="components" and i in targets:found.append(targets[i])
                    name=r.get("name","")
                    c.execute("INSERT INTO resource VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",resource(ns,page,file,r,h))
                    ids.add(i);parents[i]=parent
                    for child in r.get("children",[]):links.add((i,child))
                    for rel,refs in [("style",styles(r,ns).values()),("image",images(r)),("transition",destinations(r))]:
                        edges.extend((ns,i,rel,x) for x in refs if x)
                    counts[kind]+=1;n+=1
                if page!="root":
                    assert root["id"]==page and root["type"]=="CANVAS",(file,root["id"])
                    assert links=={(p,i) for i,p in parents.items() if i!=page},(file,"invalid child list")
                    assert all(x in ids and y in ids for x,y in links),file
                c.executemany("INSERT INTO edge VALUES(?,?,?,?)",edges)
                target=next(iter(found),{})
                c.execute("INSERT INTO canvas VALUES (?,?,?,?,?)",(ns,page,canvas,facet(ns,page,canvas,target.get("category")),target.get("node_id")))
                report[ns].append(dict(page=page,title=canvas,file=file,rows=n,types=counts,category=target.get("category"),target=target.get("node_id"),sha256=digest((ROOT/file).read_bytes())))
            c.executescript("""
            CREATE INDEX r_title ON resource(title COLLATE NOCASE);
            CREATE INDEX r_parent ON resource(ns,parent);
            CREATE INDEX r_master ON resource(ns,master);
            CREATE INDEX r_page ON resource(ns,page,kind);
            CREATE INDEX e_target ON edge(ns,relation,target);
            CREATE INDEX e_id ON edge(ns,id);
            """)
            verify_layers(report)
            overlay(c)
            c.commit()
            assert c.execute("pragma integrity_check").fetchone()[0]=="ok"
        os.replace(tmpdb,db)
    return report
@functools.lru_cache(maxsize=1)
def aliases():
    return read("knowledge/aliases.json")

@functools.lru_cache(maxsize=1)
def asset_paths():
    path=ROOT/"knowledge/assets.json.gz"
    if not path.exists():return {}
    with gzip.open(path) as f:
        return {name:paths[0] for paths in json.load(f).values() for name in paths}

def asset(ns,h):
    if h not in IMAGES[ns]:
        info = revision()[0]["sources"][ns]["assets"].get(h)
        if info:
            return {"hash":h,"scope":info["scope"],"sha256":info["sha256"]}
        raise KeyError("unknown image reference " + h)
    name=IMAGES[ns][h]
    return asset_paths().get(name,name)

def enrich(row):
    r=dict(row)
    if r.get("previousTitle") is not None:
        r["titleAtSnapshot"] = r["previousTitle"]
    r["archived"] = r.get("version") == "absent"
    meta, parts = revision()
    if r["source"] in parts and not r["archived"]:
        part = parts[r["source"]]
        if r["id"] in part["write"] or r["id"] in part["children"]:
            r["revisionFile"] = meta["path"]
    if r["id"] in meta["sources"][r["ns"]]["redacted"]:
        r["redacted"] = meta["sources"][r["ns"]]["redacted"][r["id"]]
    match=re.search(r"[A-Za-z][a-zA-Z0-9_-]*(?: [A-Za-z]+)*",r["original"] or "")
    r.update(englishFamily=match.group() if match and r["ns"]=="components" else None,states=group_state(r["title"]),approval="unreviewed",implementation="unverified")
    r["keywords"]=list(dict.fromkeys([r["title"],r["original"],r["category"]]+[k for k,v in aliases().items() if v.lower() in r["original"].lower()]))
    r["englishTitle"]=r["title"] if r["title"].isascii() else None
    return r
SELECT="""SELECT r.*,p.original,p.category,p.target,v.previousTitle,v.version FROM resource r JOIN canvas p ON r.ns=p.ns AND r.page=p.page LEFT JOIN revision v ON r.ns=v.ns AND r.id=v.id"""
def selected(history):
    return SELECT.replace("FROM resource r", "FROM (SELECT * FROM resource UNION ALL SELECT * FROM archived) r") if history else SELECT

def search(c,ns=None,node=None,title=None,keyword=None,category=None,parent=None,page=None,kind=None,used_by=None,limit=40,history=False):
    conditions=[];args=[]
    for k,v in (("r.ns",ns),("r.id",node),("p.category",category),("r.parent",parent),("r.page",page),("r.kind",kind),("r.master",used_by)):
        if v is not None:conditions.append(k+"=?");args.append(v)
    if title is not None:conditions.append("(r.title=? OR v.previousTitle=? OR trim(r.title)=trim(?) OR trim(v.previousTitle)=trim(?))");args.extend([title]*4)
    if keyword:
        terms=list(dict.fromkeys([keyword,aliases().get(keyword,keyword)]))
        clause="instr(lower(r.title||' '||coalesce(v.previousTitle,'')||' '||p.original||' '||p.category),lower(?))>0"
        conditions.append("("+ " OR ".join([clause]*len(terms))+")");args.extend(terms)
    sql=selected(history)+(" WHERE "+" AND ".join(conditions) if conditions else "")+" ORDER BY coalesce(v.version,'')='absent', hidden, r.kind NOT IN ('CANVAS','COMPONENT_SET','COMPONENT'), r.ns,r.id LIMIT ?"
    return [enrich(r) for r in c.execute(sql,[*args,limit])]
def where_used(c,ns,i,history=False):
    rows=search(c,ns=ns,node=i,history=history)
    if not rows or rows[0]["kind"] not in ("COMPONENT","COMPONENT_SET"):
        raise ValueError("expected an exact component or set in the selected namespace")
    ids=[i] if rows[0]["kind"]=="COMPONENT" else [r["id"] for r in search(c,ns=ns,parent=i,kind="COMPONENT",history=history,limit=-1)]
    wanted=set(ids)
    targets={ns:{node:{"id":node,"basis":"same-file","differences":[]} for node in ids}}
    if ns=="components":
        targets["drafts"]=master_links("drafts",[ident for ident,link in relations()["masters"].items() if link[0] in wanted])
    result=[]
    for scope,lookup in targets.items():
        if not lookup:continue
        sql=selected(history)+" WHERE r.ns=? AND r.master IN (SELECT value FROM json_each(?))"
        if not history:sql+=" AND coalesce(v.version,'')!='absent'"
        for row in c.execute(sql+" ORDER BY r.page,r.id",(scope,js(list(lookup)))):
            result.append({"ns":scope,"page":row["page"],"canvas":row["original"],"instance":row["id"],
                           "title":row["title"],"archived":row["version"]=="absent","parent":row["parent"],
                           "master":row["master"],"link":lookup[row["master"]],"source":row["source"]})
    return {"source":rows[0],"count":len(result),"instances":result}

def detail(c,ns,i,full=False,snapshot=False):
    found=search(c,ns=ns,node=i,history=snapshot)
    if not found:
        raise KeyError((ns,i,"use --snapshot for a historical node"))
    row=found[0];file=row["source"]
    graph={}
    for node,h in stream(file,snapshot=snapshot):
        graph[node["id"]]=node
        if node["id"]==i:
            if snapshot:
                row.update(title=node.get("name",""),sha=h,version="snapshot",parent=gid(node.get("parentIndex",{}).get("guid")))
                row.pop("revisionFile",None)
            elif h!=row["sha"]:
                raise ValueError("stale index, rebuild")
    if i not in graph:
        raise KeyError((ns,i,"not in this version"))
    # Documents span partition boundaries. Keep canvas traversal explicit.
    if full and graph[i]["type"]=="DOCUMENT":
        data=inspect(c,row,graph,False)
        by_id={r["id"]:r for r in search(c,ns=ns,kind="CANVAS",limit=-1,history=snapshot)}
        data["nodes"]=[graph[i]]
        data["partitions"]=[{k:by_id[child][k] for k in ("id","title","source","page","kind")}
                            for child in data["childIDs"]]
        data["partitioned"]=True
        data["treeScope"]="document root and ordered canvas references. Read each canvas with show --tree."
        return data
    data=inspect(c,row,graph,full)
    if snapshot:
        data["relationshipScope"]="current-file references only, tree from baseline"
    return data
def include_masters(c,data):
    """Expand only directly referenced master definitions, grouped by source partition."""
    if data.get("partitioned") or "nodes" not in data:
        raise ValueError("choose a canvas, frame or component instance with --tree")
    buckets=collections.defaultdict(list)
    for x in data["masterReferences"]:
        buckets[x["source"]].append(x["id"])
    masters=[]
    for source,ids in buckets.items():
        graph={v["id"]:v for v,_ in stream(source)}
        for i in ids:
            r=graph[i]
            parent=gid(r.get("parentIndex",{}).get("guid"))
            stack=[i];nodes=[];seen=set()
            while stack:
                n=stack.pop()
                if n in seen:raise ValueError("duplicate or cyclic master "+n)
                seen.add(n)
                nodes.append(graph[n]);stack.extend(reversed(graph[n]["children"]))
            masters.append(dict(id=i,source=source,title=r["name"],parent=parent,
                    variantParent=parent if graph.get(parent,{}).get("isStateGroup") else None,
                    variants=r.get("variantPropSpecs",[]),nodes=nodes))
        del graph
    data["expandedMasters"]=masters
    known={m["id"] for m in masters}
    data["missingMasters"]=[[i,m] for i,m in data["instances"] if m not in known]
    return data

def inspect(c,row,graph,full):
    ns=row["ns"];i=row["id"];r=graph[i]
    parent=graph.get(row["parent"],{})
    defs={gid(x["id"]):x.get("name") for x in parent.get("componentPropDefs",[]) if x.get("id")}
    values=[{"property":defs.get(gid(v.get("propDefId"))),"definition":gid(v.get("propDefId")),"value":v.get("value")} for v in r.get("variantPropSpecs",[])]
    data=dict(row,properties=r.get("componentPropDefs",[]),variantValues=values,
        variants=[ch for ch in r["children"] if graph.get(ch,{}).get("type")=="SYMBOL"] if r.get("isStateGroup") else [],
        childIDs=r["children"],referenceScreenshot=None,fields={})
    if ns=="components" and (ROOT/"knowledge"/(i.replace(":","-")+".png")).exists(): data["referenceScreenshot"]="knowledge/"+i.replace(":","-")+".png"
    for group,keys in GROUPS.items():
        data["fields"][group]={k:r[k] for k in keys if k in r}
    data["styles"]=styles(r,ns)
    data["styleEvidence"]=dict(style_links(ns,r))
    data["sourceLinks"]=master_links(ns,{x for x in (i,master(r)) if x})
    data["assets"]=[asset(ns,h) for h in images(r)]
    data["transitions"]=destinations(r)
    data["interaction"]=r.get("prototypeInteractions",[])
    data["layout"]=r.get("size")
    data["variantParent"]=row["parent"] if parent.get("isStateGroup") else None
    if full:
        stack=[i];seen=set();nodes=[];instances=[];refs=set();assets=set();actions=[]
        while stack:
            nid=stack.pop()
            if nid in seen:raise ValueError("cycle or repeated child "+nid)
            seen.add(nid);n=graph[nid];nodes.append(n)
            stack.extend(reversed(n["children"]))
            if n["type"]=="INSTANCE":instances.append([nid,master(n)])
            refs.update(x for x in styles(n,ns).values() if x);assets.update(images(n))
            if n.get("prototypeInteractions"):actions.append([nid,n["prototypeInteractions"]])
        data.update(nodes=nodes,instances=instances,interactions=actions,relatedStyles=sorted(refs),subtreeAssets=[asset(ns,h) for h in sorted(assets)])
        data["sourceLinks"].update(master_links(ns,{m for _,m in instances if m}))
        data["sourceDefinitions"]=[dict(x) for x in c.execute("SELECT id,title,page,source,kind,parent,sha FROM resource WHERE ns='components' AND id IN (SELECT value FROM json_each(?))",(js(sorted({link["id"] for link in data["sourceLinks"].values()})),))]
        data["usedIn"]=search(c,ns=ns,used_by=i,limit=-1)
        data["styleDefinitions"]=[dict(x) for x in c.execute("SELECT id,title,page,source FROM resource WHERE ns=? AND id IN (SELECT value FROM json_each(?))",(ns,js(sorted(refs))))]
        data["masterReferences"]=[dict(x) for x in c.execute("SELECT id,title,page,source,kind FROM resource WHERE ns=? AND id IN (SELECT value FROM json_each(?))",(ns,js(sorted({m for _,m in instances if m}))))]
    return data
GROUPS=read("standards/field-groups.json")
IMAGES={s:{h:folder+"/"+v for h,v in read(folder+"/images.json").items()} for s,folder in SOURCES.items()}
for ns,source in revision()[0]["sources"].items():
    IMAGES[ns].update({h: info["path"] for h,info in source["assets"].items() if "path" in info})


def export(c,out):
    """One independent document per real definition or business frame, all views rebuildable."""
    with zipfile.ZipFile(out,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=5) as z:
        for ns,page,file in paths():
            entries=c.execute(SELECT+" WHERE r.ns=? AND r.page=? AND (r.kind IN ('COMPONENT','COMPONENT_SET','CANVAS') OR (r.ns='drafts' AND r.kind='FRAME' AND r.parent=r.page))",(ns,page))
            graph={n["id"]:n for n,h in stream(file)}
            for entry in entries:
                row=enrich(entry);d=inspect(c,row,graph,False);i=row["id"]
                stem=ns+"/"+page.replace(":","-")+"/"+i.replace(":","-")
                z.writestr(stem+".json",js(d))
                lines=["# "+row["title"],"",f"{ns} · {i} · {row['kind']}",f"画布 {row['original']} · 父节点 {row['parent']}",f"原始记录 {file} · SHA-256 {row['sha']}","审批和前端实现待核验。完整子树、资源与反向引用可用以下命令读取。",f"\n    python tools/knowledge.py show {ns} {i} --tree","",f"直接子节点 {len(d['childIDs'])} · 变体数 {len(d['variants'])}",f"变体值 {js(d['variantValues'])}",f"尺寸 {js(d['fields']['geometry'].get('size'))} · 样式 {js(d['styles'])}"]
                z.writestr(stem+".md","\n".join(lines))
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--db",type=Path,default=DEFAULT)
    sub=p.add_subparsers(dest="action",required=True)
    b=sub.add_parser("build");b.add_argument("--report",type=Path)
    usage=sub.add_parser("where-used",help="Trace a component to instances in each Figma file")
    usage.add_argument("ns",choices=SOURCES)
    usage.add_argument("id")
    usage.add_argument("--history",action="store_true")
    q=sub.add_parser("find")
    for opt in ["ns","node","title","keyword","category","parent","page","kind","used_by"]:q.add_argument("--"+opt)
    q.add_argument("--history",action="store_true")
    q.add_argument("--limit",type=int,default=40)
    s=sub.add_parser("show");s.add_argument("ns",choices=SOURCES);s.add_argument("id");s.add_argument("--tree",action="store_true")
    s.add_argument("--snapshot",action="store_true")
    s.add_argument("--with-masters",action="store_true",help="include direct master subtrees from the current snapshot")
    sub.add_parser("export").add_argument("output",type=Path)
    a=p.parse_args()
    if a.action=="build":
        report=build(a.db)
        if a.report:a.report.write_text(js(report),encoding="utf8")
        print(js({k:sum(x["rows"] for x in v) for k,v in report.items()}));return
    c=sqlite3.connect(a.db.resolve().as_uri()+"?mode=ro",uri=True);c.row_factory=sqlite3.Row
    if c.execute("PRAGMA user_version").fetchone()[0]!=2 or c.execute("SELECT sha FROM identity").fetchone()[0]!=revision()[0]["sha256"]:
        raise ValueError("stale index, run python tools/knowledge.py build")
    if a.action=="export":export(c,a.output);return
    if a.action=="where-used":print(js(where_used(c,a.ns,a.id,a.history)));return
    if a.action=="show":
        if a.snapshot and a.with_masters:p.error("master expansion is only available for the current revision")
        data=detail(c,a.ns,a.id,a.tree or a.with_masters,a.snapshot)
        print(js(include_masters(c,data) if a.with_masters else data));return
    print(js(search(c,**{k:v for k,v in vars(a).items() if k not in ("action","db")})))
if __name__=="__main__":main()

