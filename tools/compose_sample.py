"""Render the Arena mining list adapter when a scanned prototype matches the actual Drafts board."""
import argparse
import base64
import json
from pathlib import Path
import sqlite3
from contextlib import closing

import knowledge as kb
import mining_evidence as evidence
from current_layers import revision
from figma_paths import data_url, export, color, num

ROOT = kb.ROOT
PAGE = "108762:301718"
CANVAS = "108730:195846"


def check_plan(out):
    def read(name):
        return json.loads((out / (name + ".json")).read_text("utf-8"))
    source = read("source-ast")
    plan = read("design-plan")
    mapping = read("mapping")
    selected = plan.get("page") or {}
    if (selected.get("id") != PAGE or selected.get("parent") != CANVAS or
            selected != mapping.get("page") or not mapping["modules"] or
            not selected.get("hits") or not selected.get("structure")):
        return None
    classes = {c for node in source["nodes"] for c in node["attr"].get("class", "").split()}
    if not {"app-shell", "mining-page-title", "main-tabs", "task-table", "list-toolbar",
            "task-code-line", "main-content", "sidebar-nav"}.issubset(classes):
        return None
    if plan["source"] != read("manifest")["sha256"]:
        raise ValueError("source mismatch")
    return plan, mapping, read("states")


def render(out, sample, db):
    proof = check_plan(out)
    if proof is None:
        return False
    plan, mapping, states = proof
    with closing(sqlite3.connect(db.resolve().as_uri()+"?mode=ro",uri=True)) as conn:
        conn.row_factory = sqlite3.Row
        if conn.execute("SELECT sha FROM identity").fetchone()[0] != revision()[0]["sha256"]:
            raise ValueError("different knowledge revision")
        fingerprint = kb.digest((out/"source-journeys.json").read_bytes()+Path(evidence.__file__).read_bytes()+revision()[0]["sha256"].encode())
        cache=out/"route-design-plan.json"
        deep=json.loads(cache.read_bytes()) if cache.exists() else {}
        if deep.get("fingerprint")!=fingerprint:
            deep=evidence.resolve(conn,out,plan["source"])
            deep["fingerprint"]=fingerprint
            cache.write_text(kb.js(deep),encoding="utf8")
        board = kb.detail(conn, "drafts", PAGE, True)
        graph = {node["id"]:node for node in board["nodes"]}
        if len(graph) != plan["page"]["count"] or board["title"] != plan["page"]["title"]:
            raise ValueError("page evidence changed")
        needed = {"108762:301720", "108762:301737", "108821:256493"}
        masters = {i:kb.master(graph[i]) for i in sorted(needed)}
        refs = {r["id"]:r for r in board["masterReferences"]}
        for source in {refs[m]["source"] for m in masters.values()}:
            # Read one partition only, once for all requested master definitions.
            raw = {r["id"]:r for r,_ in kb.stream(source)}
            stack = [m for m in masters.values() if refs[m]["source"]==source]
            while stack:
                i = stack.pop()
                if i in graph:
                    continue
                graph[i] = raw[i]
                stack.extend(graph[i].get("children", []))
            del raw
    graph.update({r["id"]:r for r,h in kb.stream("yinglong/Drafts/layers/108730-195846.jsonl.gz")})
    bg = graph["102745:89698"]
    if kb.gid(bg["parentIndex"]["guid"]) != masters["108762:301720"]:
        raise ValueError("image is not from the selected board")
    asset, = kb.images(bg)
    path = kb.asset("drafts",asset)
    if not isinstance(path,str):
        raise ValueError("missing page background")
    image = (ROOT/path).read_bytes()
    if not image.startswith(b"\x89PNG"):
        raise ValueError("expected PNG background")
    urls = {"backdrop":"data:image/png;base64,"+base64.b64encode(image).decode()}
    icons = {"quick":"108815:224428","edit":"108821:256435","delete":"108821:256441",
             "mark":"101199:60597","scales":"101199:60592"}
    for name, i in icons.items():
        t = graph[i]["transform"]
        frame = graph[kb.gid(graph[i]["parentIndex"]["guid"])]["size"]
        box = [-t["m02"],-t["m12"],frame["x"],frame["y"]] if name=="scales" else None
        urls[name] = data_url(export(graph,i,name not in ("mark","scales"),box))
    refs = {
        ".sidebar":"108762:301737",".brand":"101199:60595",".sidebar-nav":"101199:60685",
        ".mining-page-title h1":"108762:301742",".main-tabs":"108762:301744",
        ".mining-page-title .primary":"108762:301777",".mining-config-menu summary":"108762:301764",
        ".task-list .search":"108762:301787",
        '.task-list select[aria-label="挖掘类型"]':"108762:301788",
        '.task-list select[aria-label="来源类型"]':"108762:301792",
        '.task-list select[aria-label="任务状态"]':"108762:301795",
        '.task-list select[aria-label="挖掘方式"]':"108762:301796",
        '.task-list select[aria-label="数据用途"]':"108762:301797",
        '.task-list select[aria-label="需求负责人"]':"108762:301798",
        '.task-list select[aria-label="执行人"]':"108762:301800",
        ".task-table tbody tr:has(.task-code-line)":"108821:256492",
        ".task-table .data-quantity":"108822:270499",".task-table .progress":"108822:270500",
        ".task-table .chips .chip":"108762:303649",".task-table .row-actions":"108762:303693",
        ".task-list .paging":"108762:301850"
    }
    refs.update(evidence.MODULES)
    def source(i):
        r=graph[i]
        m=kb.master(r)
        value={"id":i,"type":r["type"],"title":r["name"],"master":m,
               "styles":kb.styles(r,"drafts"),"publication":board["sourceLinks"].get(m)}
        return {k:v for k,v in value.items() if v}
    # Contextual references describe the source of a visual rule. They do not authorize variants.
    stylemap = {selector:source(i) for selector,i in refs.items()}
    fields = {
        "nav-width": ("108762:301737","size","x"),
        "nav-pad": ("108762:301737","stackHorizontalPadding"),
        "heading": ("108762:301742","fontSize"),
        "tab-height": ("108762:301745","size","y"),"tab-pad":("108762:301745","stackHorizontalPadding"),
        "tab-gap":("108762:301744","stackSpacing"),"tab-radius":("108762:301745","cornerRadius"),
        "button-height": ("108762:301777","size","y"),"button-radius":("108762:301777","cornerRadius"),
        "button-pad": ("108762:301777","stackHorizontalPadding"),
        "control-height":("108762:301792","size","y"),"control-radius":("108762:301792","cornerRadius"),
        "control-pad": ("108762:301792","stackHorizontalPadding"),
        "row-height": ("108821:256493","size","y"),"row-radius":("108762:303638","cornerRadius"),
        "row-gap":("108821:256493","stackSpacing"),"row-font":("108762:303640","fontSize"),
        "action-size":("108815:224417","size","x"),"track-height":("108822:270500","size","y"),
        "page-height": ("108762:301850","size","y")
    }
    values={}
    for name,chain in fields.items():
        obj=graph
        for key in chain:
            obj = obj[key]
        values[name]=num(obj)+"px"
    for name,i in {"heading-ink":"108762:301742","primary":"108762:301777","tab-active":"108762:301745",
                   "neutral-tag":"108762:303649","row-bg":"108762:303638","action-bg":"108815:224418"}.items():
        paint=next(p for p in graph[i]["fillPaints"] if p.get("visible",True) and p["type"]=="SOLID")
        values[name]=color(paint["color"])
        fields[name]=(i,"fillPaints")
    fade=next(f for f in bg["fillPaints"] if f["type"]=="GRADIENT_LINEAR" and f.get("visible",True))
    stops=fade["stops"]
    t=fade["transform"]
    if not t.get("m01") or abs(t.get("m00",0))>.000001:
        raise ValueError("changed background gradient")
    def stop(s):
        c=s["color"]
        shade=color(c)+f'{round(255*c["a"]):02x}'
        location=100*(s["position"]-t["m02"])/t["m01"]
        return shade+" "+num(location)+"%"
    values["fade"]="linear-gradient(to bottom,"+",".join(stop(s) for s in reversed(stops))+")"
    fields["fade"]=(bg["id"],"fillPaints","GRADIENT_LINEAR")
    evidence.assets(graph,urls,icons,values,fields)
    provenance={**{k:deep[k] for k in ("screens","library","routes")},"namespace":"drafts","canvas":CANVAS,"page":PAGE,"title":board["title"],
                "sourceHash":plan["source"],"revision":revision()[0]["sha256"],
                "evidence":"design sample","approval":"unreviewed","references":stylemap,
                "definitions":masters,"vectors":icons,"background":{"node":bg["id"],"asset":path,"sha256":kb.digest(image)},
                "tokens":fields,"values":values,
                "reviewPending":len(plan["pending"]),"preservedBindings":len(plan["bindings"]),
                "states":[{"trigger":s["action"],"candidate":s["ranked"][0]["id"]} for s in states if s["ranked"]]}
    (out/"sample-plan.json").write_text(json.dumps(provenance,ensure_ascii=False,indent=2),encoding="utf8")
    snippet = "\n".join("--yl-"+key+":"+v+";" for key,v in values.items())
    empty=urls.pop("empty")
    media = "\n".join('--yl-'+key+':url("'+uri+'");' for key,uri in urls.items())
    css=(ROOT/"core/mining.css").read_text("utf-8-sig")+"\n"+(ROOT/"core/mining-views.css").read_text("utf-8-sig")
    css=css.replace("var(--yl-empty)",'url("'+empty+'")')
    runtime=(ROOT/"core/mining-runtime.js").read_text("utf-8-sig")
    payload=kb.js(provenance).replace("<","\\u003c")
    original=(out/"preview.html").read_text("utf8")
    if original.count("data-yl-tokens")!=1:
        raise ValueError("missing Arena renderer")
    head=original.lower().rindex("</head>")
    html=original[:head]+f'<style data-yl-design="{PAGE}">:root{{{snippet}\n{media}}}\n{css}</style>\n'+original[head:]
    end=html.lower().rindex("</body>")
    html=html[:end]+f'<script type="application/json" id="yl-evidence">{payload}</script>\n<script type="module">{runtime}</script>\n'+html[end:]
    if sample.resolve() == (out/"preview.html").resolve():
        raise ValueError("keep functional preview separate from the styled sample")
    sample.write_text(html,encoding="utf8",newline="\n")
    return True


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("out",type=Path)
    cli.add_argument("--db",type=Path,default=kb.DEFAULT)
    args=cli.parse_args()
    if check_plan(args.out) and not args.db.exists():
        kb.build(args.db)
    print("design.html" if render(args.out,args.out/"design.html",args.db) else "no verified layout adapter")

