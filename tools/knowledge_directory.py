"""Keep existing target categories and Figma canvas names as the primary facets."""
from pathlib import Path
import json
ROOT=Path(__file__).resolve().parents[1]
LABELS={"01-foundations":"基础设计规范","02-page-templates":"页面模板","03-ai-experience":"AI 体验","04-basic-components":"基础组件","05-navigation":"导航组件","06-form-input":"表单与数据输入","07-data-display":"数据展示","08-feedback":"反馈与消息","09-layout-and-pattern-demos":"布局与模式示例"}
FILES={"components":("应龙组件_终极形态","750:23479"),"drafts":("应龙 Drafts","0:1")}
def category(ns,i,title,existing):
    if existing:return existing
    if i=="root":return "文档根"
    if title=="Internal Only Canvas":return title
    if not title.strip():return "空白标题"
    if title=="---":return "原稿分隔符"
    if title.startswith("▾"):return "原稿分组标题"
    return title.strip()
def directory(meta,out):
    delta=json.loads((ROOT/"knowledge/updates.json").read_text("utf8"))
    meta["deltaSha256"]=delta["sha256"]
    lines=["# 两份应龙 Figma 文件的完整分类目录","","分类沿用组件清单和业务原画布。表内省略首尾空格，机器目录保留原值。表内统计为合并增量后的当前版本，链接指向基础分片，完整节点请用查询命令读取。组件数按 SYMBOL 统计，包含变体。分隔符、内部母版和空白页也可按 ID 检索。","","[查询说明](README.md) · [机器目录](catalog.json) · [验收数据](coverage.json)",""]
    for ns,(name,entry) in FILES.items():
        pages=meta[ns]
        key=meta["source"]["figma_file_key" if ns=="components" else ns]
        lines.extend([f"## {name}","","入口 "+entry+" · "+key+f" · {len(pages)-1} 个画布和 1 个文档根",""])
        for p in pages:
            p["category"]=category(ns,p["page"],p["title"],p.get("category"))
            previous=delta["sources"][ns]["previousTitles"].get(p["page"])
            if previous:p["previousTitle"]=previous
        for group in sorted({p["category"] for p in pages}):
            rows=[p for p in pages if p["category"]==group]
            lines.extend(["### "+LABELS.get(group,group)+"","", "| 原始 Title | Canvas ID | 重点节点 | 记录 | Frame | 组件集 | 组件 | 实例 | 变体记录 | 交互节点 |","|---|---|---|---:|---:|---:|---:|---:|---:|---:|"])
            for p in rows:
                kind=p["types"];e=p["evidence"]
                label=p["title"].strip().replace("|","\\|") or "（空白）"
                if p.get("previousTitle"):label=p["previousTitle"]+" → "+label
                rid=p["page"] if p["page"]!="root" else "0:0"
                cells=[f"[{label}](../{p['file']})",rid,p.get("target") or "—",p["rows"],*[kind.get(k,0) for k in ["FRAME","COMPONENT_SET","COMPONENT","INSTANCE"]],e.get("variants",0),e.get("interactions",0)]
                lines.append("| "+" | ".join(map(str,cells))+" |")
            lines.append("")
    (out/"directory.md").write_text("\n".join(lines),encoding="utf8",newline="\n")
    (out/"catalog.json").write_text(json.dumps(meta,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf8",newline="\n")
if __name__=="__main__":
    out=ROOT/"knowledge"
    directory(json.loads((out/"catalog.json").read_text("utf8")),out)
