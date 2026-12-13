"""Resolve observed routes against original, title-qualified Drafts trees and component sets."""
import base64
import collections
import json
from pathlib import Path
import knowledge as kb
from figma_paths import export,data_url,num,color

CANVAS="108730:195846"
# A known template is a candidate only after the source fingerprint, title, branch, and anatomy match.
SCREENS={
 "tasks":("数据挖掘","108762:301718","task-table","任务编码,挖掘任务,数据用途"),
 "cards":("数据挖掘","108732:251141","record-cards","快捷挖掘,新增挖掘任务,我的"),
 "records":("数据挖掘","108821:256997","record-table","场景模板,执行状态,任务编号"),
 "mine":("数据挖掘","108828:271513","task-section-tabs","我的挖掘任务,任务编码,挖掘类型"),
 "mine-records":("数据挖掘","108828:279887","record-table","我的挖掘任务记录,执行状态,场景模板"),
 "detail":("数据挖掘","108840:373693","task-workspace","挖掘结果,数据流转进度,场景编排,基本信息"),
 "overview":("任务概览","108922:390940","task-workspace-info","数据规则,场景编排,任务编码"),
 "columns":("动态列配置","101186:63077","dialog","自定义设置表格列"),
 "import":("数据挖掘-挖掘需求-导入挖掘记录","102586:274676","dialog","数据挖掘,需求"),
 "imports":("数据挖掘-挖掘需求-详情","102586:281759","mining-records","数据挖掘"),
 "new":("任务发起","102586:297685","wizard","任务信息,任务编码,预览检查"),
 "quick":("任务发起","101118:113872","interval","车辆选择,时间段选择,采集类型"),
 "scenes":("任务发起","101118:114100","scene-fields","静态筛选,自车筛选"),
 "confirm":("任务发起","101118:114250","wizard","预览检查,采集类型,数据过滤"),
 "quality":("质检","103184:263223","replay-review-tools","抽检,摄像头,主视图"),
 "replay":("结果集","105975:253256","replay-page","切片列表,完成质检"),
 "media":("回放","105664:212298","replay-playback-controls","倍速"),
 "dataset":("生成数据集","105664:214593","dialog","生成数据集,数据用途"),
 "labels":("新建标签","102726:260234","rule-form","基础信息,版本,类型"),
 "picker":("场景配置","104794:275538","tag-group","场景标签"),
}
COMPONENTS={
 "button":("Button 按钮","22709:32356",".button","base 基础,medium,primary,rectangle,normal,图标=false"),
 "input":("input 输入框","25535:53727","input:not([type]),input[type=text]","medium,normal,off"),
 "textarea":("textarea 多行文本框","26786:74773","textarea","medium,normal"),
 "select":("Select 选择器","30477:106261","select","medium,normal,展开=false"),
 "date":("DatePicker-input 日期选择输入框","36058:296433","input[type=date],input[type=datetime-local]","medium,normal"),
 "check":("Checkbox 多选","43606:305674","input[type=checkbox]","normal,已选=false,禁用=false"),
 "radio":("Radio 单选","43606:305593","input[type=radio]","normal,已选=false"),
 "number":("InputNumber数字输入框","42467:306736","input[type=number]","medium,normal"),
 "tabs":("normalTabs 选项卡-默认主题","35336:308101",".tabs","top,数量=3,图标=false,添加选项卡=false"),
 "stage":("Steps 步骤条","43755:319933",".steps","数量=3,横向,默认,图标=false"),
 "form":("Form 表单","137523:64265",".form-grid","vertical,medium"),
 "tag":("Tag 标签","31277:112840",".chip,.status","small,light,default"),
 "dialog":("Dialog 对话框","42005:300073","dialog","关闭按钮=true,全屏=false,info"),
 "drawer":("Drawer 抽屉","45844:333905","dialog.drawer","right,蒙层=true"),
 "empty":("空状态","22926:67453",".empty","基础,尺寸=小"),
 "progress":("Progress 进度条","45354:322335",".progress","line,normal"),
 "switch":("Switch 开关","45757:378284",".switch","禁用=false,加载=false,small"),
 "uploader":("Upload 上传","43995:310836",".file-upload","file"),
 "table":("应龙态表格","22836:55288","table","常规表格"),
 "card":("Card 卡片","74433:228292",".record-card","头部=true,覆盖图=false"),
 "search":("Search","78092:236156",".search","前缀=true,填充=false"),
 "slider":("Slider 滑块","46777:353245","input[type=range]","normal"),
 "tree":("Tree 树结构","50051:530276",".ego-tree,.rule-cascade","checkbox"),
 "fold":("Collapse 折叠面板","74387:227326","details","normal"),
 "pages":("Pagination 分页","45617:338270",".paging","medium"),
 "menu":("dropdown 下拉菜单","29659:91099",".mining-config-menu","normal"),
 "message":("Message 全局提示","46808:353137",".toast.visible","success"),
 "alert":("Alert 警告","50065:533101",".form-error","error"),
 "facts":("Descriptions 描述","94575:157286",".facts","vertical"),
 "breadcrumb":("Breadcrumb 面包屑","43657:306177",".topbar","normal"),
}
MODULES={
 ".task-page-title":"108840:373704",".task-page-actions":"108893:298933",
 ".task-workspace-grid":"108840:373731",".task-workspace-activity":"108840:374795",
 ".task-workspace-activity>.task-section-tabs":"108847:53299",
 ".task-workspace-info":"108841:375692",".task-workspace-info>.task-section-tabs":"108841:375693",
 ".task-workspace-info>.info-block:not(.task-related)":"108841:375702",
 ".task-workspace-info .facts>div":"108841:375717",
 ".task-workspace-info .chips .chip":"108922:390370",
 ".task-related":"108841:375748",".result-metrics":"108847:53470",
 ".result-metrics>div:nth-child(1)":"108847:53484",".result-metrics>div:nth-child(2)":"108847:53519",
 ".result-metrics>div:nth-child(3)":"108847:53555",".task-results-panel":"108847:53643",
 ".task-results-panel .record-card":"108901:387396",".task-flow-panel":"108895:384272",
 ".task-results-panel .paging":"108901:385975",".task-list .record-cards":"108732:251225",
 ".task-list .record-card":"108751:294623",".record-table":"108821:257099",
 ".toast.visible":"108828:371445",
}
def compact(n):
    return {"id":n['id'],"title":n['name'],"type":kb.role(n),"parent":kb.gid(n.get("parentIndex",{}).get("guid")),"size":n.get('size'),"master":kb.master(n)}

def component(c,name,i,terms):
    row=kb.search(c,"components",node=i,kind="COMPONENT_SET")[0]
    if row["title"]!=name:raise ValueError((name,row["title"]))
    tree=kb.detail(c,"components",i,True)
    g={n['id']:n for n in tree['nodes']}
    variants=[g[x] for x in tree['variants'] if g[x].get('visible',True)]
    if not variants: raise ValueError(i)
    def rank(n):
        return sum(t.lower() in n["name"].lower() for t in terms.split(","))
    top=max(map(rank,variants))
    tied=[n for n in variants if rank(n)==top]
    chosen=tied[0] if len(tied)==1 and top else None
    sample=[compact(n) for n in tied[:3]]
    return {**compact(g[i]),"ns":"components","page":row["page"],"source":row["source"],
         "nodes":len(g),"variantCount":len(variants),"candidates":sample,
         "variant":chosen["id"] if chosen else None,"candidateCount":len(tied),
         "stateExamples":list(dict.fromkeys(s for x in variants for s in kb.group_state(x["name"])))[:18],
         "properties":len(tree["properties"]),"styles":tree["relatedStyles"][:12],
         "interactionCount":len(tree["interactions"]),"approval":"unreviewed"}

def resolve(c,out,source_hash):
    journeys=json.loads((out/"source-journeys.json").read_bytes())
    if not journeys["pass"] or journeys["sha256"]!=source_hash:raise ValueError("complete source journeys required")
    steps=journeys["steps"]
    classes=set(x for s in steps for x in s["classes"])
    libraries={}
    for key,(name,i,selector,terms) in COMPONENTS.items():
        libraries[key]={**component(c,name,i,terms),"selector":selector}
    by_file=collections.defaultdict(list)
    for key,(name,i,cls,terms) in SCREENS.items():
        if cls not in classes:raise ValueError(("source layout not verified",key,cls))
        candidates=kb.search(c,ns="drafts",title=name,kind="FRAME",parent=CANVAS if key in ("tasks","cards","records","mine","mine-records","detail","overview") else None,limit=-1)
        selected=next((r for r in candidates if r["id"]==i),None)
        if not selected:raise ValueError(("title mismatch",key,i))
        by_file[selected["source"]].append((key,selected,terms,len(candidates)))
    pages={}
    for file,items in by_file.items():
        g={n['id']:n for n,_ in kb.stream(file)}
        for key,row,terms,count in items:
            t=kb.inspect(c,row,g,True)
            nodes=t["nodes"]
            labels=" ".join(x.get("textData",{}).get("characters","") for n in nodes for x in [n,*n.get('symbolData',{}).get('symbolOverrides',[])])
            if not all(v in labels for v in terms.split(",")):raise ValueError(("structure mismatch",key,terms))
            if key in ("tasks","cards","mine","mine-records","detail","records") and t['layout']['x']<1900:raise ValueError("different desktop width")
            pages[key]={**compact(nodes[0]),"ns":"drafts","source":file,"nodes":len(nodes),"titleCandidates":count,
                "evidence":terms.split(","),"instances":len(t["instances"]),"masters":[x["id"] for x in t["masterReferences"]],
                "sourceLinks":t["sourceLinks"],"styles":t["relatedStyles"][:16],"interactionCount":len(t["interactions"]),
                "scope":"screen" if row["parent"]==CANVAS and key!="overview" else "module","approval":"unreviewed"}
        del g
    def view(s):
        r=s["route"].split("?")[0].split("/")[1];cls=s["classes"]
        if r=="mine":return "mine-records" if "record-table" in cls else "mine"
        if r=="task":return "detail" if "task-workspace" in cls else "empty"
        if r=="tasks":return "cards" if "record-cards" in cls else "tasks"
        return r
    routes={k:{"page":pages[k]["id"] if k in pages and pages[k]["scope"]=="screen" else None,
              "scope":pages[k]["scope"] if k in pages else "component-only",
              "states":sum(view(x)==k for x in steps)} for k in sorted(set(map(view,steps)))}
    return {"screens":pages,"library":libraries,"routes":routes,"steps":len(steps)}

def assets(graph,urls,icons,values,fields):
    for i,(index,encoded) in kb.read("knowledge/mining-glyphs.json").items():
        n=graph[i]
        fill,=n['fillGeometry']
        if index!=fill['commandsBlob']:raise ValueError("source glyph changed")
        n["paths"]={"fill":[dict(fill,commandsBlob=base64.b64decode(encoded,validate=True).hex())]}
    for name,i in {"total":"108847:53505","valid":"108847:53540","dataset":"108901:387390",
                   "go-back":"108840:373706","detail-edit":"108895:298971","detail-quick":"108893:298949"}.items():
        urls[name]=data_url(export(graph,i,name.startswith("detail-")))
        icons[name]=i
    def embedded(h):
        path=kb.asset('components',h)
        raw=(kb.ROOT/path).read_bytes()
        return "data:image/"+("png" if raw.startswith(b'\x89PNG') else "jpeg")+";base64,"+base64.b64encode(raw).decode()
    empty={r["id"]:r for r,h in kb.stream("yinglong/源组件库/layers/134323-63004.jsonl.gz")}
    if empty["22926:40706"]["name"]!="状态=暂无数据":raise ValueError("empty state revision")
    urls["empty"]=data_url(export(empty,"22926:40706",image=embedded))
    icons["empty"]="22926:40706"
    for key,i,field in [("side","108841:375692","x"),("section-tabs","108847:53299","y"),("drawer-head","108841:375693","y"),
                        ("metric-height","108847:53470","y"),("metric-inner","108847:53484","y"),("metric-track","108847:53559","y")]:
        values[key]=num(graph[i]["size"][field])+"px";fields[key]=(i,"size",field)
    for key,i,field in [("panel-gap","108840:373731","stackSpacing"),("panel-radius","108840:374795","cornerRadius"),
                        ("panel-stack","108847:53308","stackSpacing"),("info-gap","108841:375702","stackSpacing")]:
        values[key]=num(graph[i][field])+"px";fields[key]=(i,field)
    for key,i in [("detail-bg","108840:373693"),("metric-muted","108847:53563"),("valid-color","108847:53552")]:
        values[key]=color(graph[i]['fillPaints'][0]['color']);fields[key]=(i,"fillPaints")
    stops=graph["108847:53470"]["fillPaints"][0]["stops"]
    values["metric-bg"]="linear-gradient(90deg,"+",".join(color(s["color"])+" "+num(100*s['position'])+"%" for s in stops)+")"
    fields["metric-bg"]=("108847:53470","fillPaints")

