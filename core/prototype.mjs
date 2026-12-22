import {controlKind,selectionSpec,matchesSelection} from "./selection.mjs";
import fs from "node:fs";
import { catalog, packed, records, styleReferences } from "./current-layers.mjs";
import { createHash } from "node:crypto";
import { supported } from "../packages/shared/model.mjs";
import { library } from "./library.mjs";
const read = (p) => fs.readFileSync(p, "utf8"),
  json = (p) => JSON.parse(read(p));
const norm = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
const guid = (g) => g && g.sessionID + ":" + g.localID;
const digest = (x) =>
  createHash("sha256").update(JSON.stringify(x)).digest("hex");
const graphCache=new Map();
let frameIndex;
function pageGraph(file){
 if (graphCache.has(file))return graphCache.get(file);
 const graph=new Map();
 for(const {r} of records(file)){
   if(graph.has(r.id))throw Error("duplicate ID "+r.id);
   graph.set(r.id,r);
 }
 for(const n of graph.values()){
   for(const id of n.children){
     const child=graph.get(id);
     if(!child || guid(child.parentIndex?.guid)!==n.id) throw Error("wrong parent "+id);
   }
 }
 if(graphCache.size>=2)graphCache.delete(graphCache.keys().next().value);
 graphCache.set(file,graph);
 return graph;
}
function textValues(n){
 return [n.textData?.characters,...(n.symbolData?.symbolOverrides||[]).filter(o=>o.visible!==false).map(o=>o.textData?.characters)].map(norm).filter(Boolean);
}
function visibleTree(tree) {
 const invisible=new Set();
 return tree.filter(n=>{
   if(n.visible===false||n.opacity===0||n.isSoftDeleted||n.phase==="REMOVED"||invisible.has(guid(n.parentIndex?.guid))){
     invisible.add(n.id);return false;
   }
   return true;
 });
}
export function walk(root, map, seen = new Set()) {
  if (!root || seen.has(root.id))
    throw Error("missing or repeated child " + root?.id);
  seen.add(root.id);
  return [root, ...root.children.flatMap((id) => walk(map.get(id), map, seen))];
}
export function retrieve(a, viewport) {
  const words = new Set(
    a.nodes
      .filter((n) => n.visible)
      .flatMap((n) => [n.text, n.label])
      .map(norm)
      .filter((x) => x.length >= 2 && x.length < 40),
  );
  const title = norm(a.title.split(/[·|—]/)[0]);
  const {meta}=catalog();
  frameIndex??=packed("samples");
  const headings=new Set(a.nodes.filter(n=>n.visible && (/^h[1-3]$/.test(n.tag) || n.role==="heading" || /page-title/.test(n.attr?.class||""))).map(n=>norm(n.text||n.label)).filter(Boolean));
  function scoreTitle(name,primary) {
    const t=norm(name);
    if(!t || t.length<2 || /^(frame|group)[0-9]*$/.test(t))return 0;
    if(t===title)return primary?100:95;
    if(headings.has(t))return 85;
    if(title && (title.includes(t) || (title.length>=2 && t.includes(title))))return primary?65:60;
    return words.has(t)?(primary?22:10):0;
  }
  const pages=meta.drafts.filter(p=>!["0:2","root"].includes(p.page)).map(p=>{
    const samples=frameIndex.filter(x=>x.page===p.page);
    const pageScore=Math.max(scoreTitle(p.title,true),scoreTitle(p.previousTitle,true),...p.title.split(/[、，/]/).map(t=>scoreTitle(t,true)));
    const boardScore=Math.max(0,...samples.map(b=>Math.max(scoreTitle(b.title,false),scoreTitle(b.previousTitle,false))));
    return {id:p.page,name:p.title,previousTitle:p.previousTitle,file:p.file,score:Math.max(pageScore,boardScore),pageScore,boardScore};
  }).sort((a,b)=>b.score-a.score);
  const boards=[], trees=new Map();
  for(const p of pages.filter(x=>x.score && (x.score===pages[0].score || (x.score>=85 && pages[0].score>=85)))){
    const file=p.file;
    const map=pageGraph(file);
    const root=map.get(p.id);
    if(!root || root.type!=="CANVAS" || root.name!==p.name)throw Error("stale canvas title "+p.id);
    const indexed=new Map(frameIndex.filter(f=>f.page===p.id).map(f=>[f.id,f]));
    for(const id of root.children){
      const b=map.get(id);
      if(b.type!=="FRAME" || b.visible===false || b.isSoftDeleted || !b.size?.x || !b.size?.y)continue;
      const facts=indexed.get(id);
      if(!facts||facts.title!==b.name)throw Error("stale board "+id);
      const boardTitleScore=Math.max(scoreTitle(b.name,false),scoreTitle(facts.previousTitle,false));
      if(p.pageScore<60 && p.boardScore>p.pageScore && boardTitleScore!==p.boardScore)continue;
      const tree=walk(b,map);
      if(tree.length!==facts.nodes)throw Error("incomplete board "+id);
      const visible=visibleTree(tree);
      const texts=new Set(visible.flatMap(textValues));
      const hits = [...words].filter((x) => texts.has(x));
      const names = visible
        .map((n) => n.name)
        .join(" ")
        .toLowerCase();
      const structure = [
        ...new Set(
          a.nodes
            .filter((n) => n.visible)
            .map(kind)
            .filter((k) => k && names.includes(k.toLowerCase())),
        ),
      ];
      const geometry =
        ((Math.min(viewport.width, b.size.x) /
          Math.max(viewport.width, b.size.x)) *
          Math.min(viewport.height, b.size.y)) /
        Math.max(viewport.height, b.size.y);
      const cardCount = a.nodes.filter(
        (n) => n.visible && kind(n) === "Card" && n.w > 160 && n.h > 80,
      ).length;
      const tileGroups = new Map();
      for (const node of visible)
        if (
          node.size?.x > b.size.x * 0.12 &&
          node.size.x < b.size.x * 0.45 &&
          node.size.y > 80 &&
          node.size.y < b.size.y * 0.5
        ) {
          const key =
            guid(node.parentIndex?.guid) +
            "/" +
            node.size.x +
            "x" +
            node.size.y;
          tileGroups.set(key, (tileGroups.get(key) || 0) + 1);
        }
      const repeat = Math.max(0, ...tileGroups.values());
      const cardScore = cardCount >= 3 && repeat >= 3 ? 18 : 0;
      const score =
        cardScore +
        (boardTitleScore>=85?30:boardTitleScore>=60?14:0) +
        hits.length * 2 +
        structure.length * 3 +
        geometry * 10;
      boards.push({
        id,
        title:b.name,
        snapshotTitle:facts.previousTitle||b.name,
        parent:p.id,
        titleScore:boardTitleScore,
        file,
        size: b.size,
        hits,
        geometry,
        structure,
        cardCount,
        repeat,
        cardScore,
        score,
        count: tree.length,
        instances: tree.filter((x) => x.type === "INSTANCE").length,
        sha256: digest(tree),
      });
      trees.set(id, tree);
    }
  }
  boards.sort((a, b) => b.score - a.score);
  const best = boards[0];
  return {
    pages,
    boards,
    trees,
    best:
      best && best.hits.length && best.score !== boards[1]?.score ? best : null,
  };
}
export function kind(n) {
  const semantic=controlKind(n);
  if(semantic)return semantic;
  const c = n.attr.class || "",
    t = n.tag;
  if (t === "input")
    return n.attr.type === "date"
      ? "DatePicker"
      : /搜索|查询|search/i.test(n.label + " " + n.attr.type)
        ? "Search"
        : n.attr.type === "checkbox"
          ? "Checkbox"
          : "Input";
  if (t === "select") return "Select";
  if (t === "svg") return "Icon";
  if (t === "a" || /text-link|link-button/.test(c)) return "Link";
  if (/page-number|paging/.test(c) || /^(上一页|下一页)$/.test(n.label))
    return "Pagination";
  if (/nav-item|sidebar-nav/.test(c)) return "Menu";
  if (/^(tabs|main-tabs)\b/.test(c) || n.role === "tab") return "Tabs";
  if (t === "summary") return "Dropdown";
  if (t === "button") return "Button";
  if (/^(table|form|dialog|progress|textarea)$/.test(t))
    return t === "textarea" ? "Input" : t[0].toUpperCase() + t.slice(1);
  if (n.role === "dialog" || /(^| )dialog( |$)/.test(c)) return "Dialog";
  if (/(^|[- ])(status|tag)([- ]|$)/.test(c)) return "Tag";
  if (/\bcard\b/.test(c)) return "Card";
  if (/\bavatar\b/.test(c)) return "Avatar";
  if (/\bdrawer\b/.test(c)) return "Drawer";
  if (n.action) return "Unknown";
}
export const region = (n) =>
  /^(aside|header|main|section|nav|footer|article|form|dialog|table)$/.test(
    n.tag,
  ) ||
  /\b(toolbar|filter-row|tabs|sidebar|paging|topbar|surface|page-title|drawer|card)\b/.test(
    n.attr.class || "",
  );
function sample(png, n) {
  const x = Math.floor(n.x + Math.min(8, n.w / 2)),
    y = Math.floor(n.y + n.h / 2);
  if (x < 0 || y < 0 || x >= png.width || y >= png.height) return null;
  return [
    ...png.data.subarray((y * png.width + x) * 4, (y * png.width + x) * 4 + 3),
  ];
}
const cache = new Map();
export function search(q, category) {
  const aliases = json("knowledge/aliases.json");
  q = Object.hasOwn(aliases, q) ? aliases[q] : q;
  const { targets, source_file_key } = json("standards/figma-link-input.json");
  return targets
    .filter(
      (t) =>
        (!category || category === t.category) &&
        (!q ||
          t.node_id === q ||
          norm(t.title).includes(norm(q)) ||
          t.category === q),
    )
    .map((t) => ({
      ...t,
      source_file_key,
      path: "yinglong/组件终极形态/" + t.node_id.replace(":", "-") + ".md",
    }));
}
function variants(t) {
  const linked = library(t);
  if (linked) return linked.symbols;
  if (!cache.has(t.path)) {
    const rows = fs.existsSync(t.path)
      ? read(t.path)
          .split("\n")
          .map((l) => l.split("|").map((v) => v.trim()))
          .filter((r) => r[3] === "SYMBOL")
          .map(([, name, id, , size, radius]) => {
            const [w, h] = size.split("×").map(Number);
            return { id, name, w, h, radius };
          })
      : [];
    cache.set(t.path, rows);
  }
  return cache.get(t.path);
}
const ratio = (a, b) => (a && b ? Math.min(a, b) / Math.max(a, b) : 0);
export function plan(a, result,symbols=[]) {
  const masters=new Map(symbols.map(s=>[s.id,s]));
  const { best, trees } = result,
    tree = trees.get(best?.id) || [];
  prepare(tree);
  const visible=visibleTree(tree);
  const modules = a.nodes.filter(region).map((n) => {
    const scope = a.nodes.slice(n.id, n.id + 1 + count(n, a.nodes));
    const words = new Set(
      scope.map((x) => norm(x.text || x.label)).filter((s) => s.length >= 2),
    );
    const candidates = visible
      .filter((x) => x.size && ["FRAME", "INSTANCE", "GROUP"].includes(x.type))
      .map((x) => {
        const hits = treeWords.get(x.id) || [];
        return {
          id: x.id,
          title: x.name,
          hits: hits.filter((w) => words.has(w)),
          geometry: ratio(n.w, x.size.x) * ratio(n.h, x.size.y),
        };
      })
      .filter((x) => x.hits.length)
      .sort((x, y) => y.hits.length * y.geometry - x.hits.length * x.geometry)
      .slice(0, 3);
    return { id: n.id, heading: n.label, candidates };
  });
  function count(n, all) {
    return n.children.reduce((s, i) => s + 1 + count(all[i], all), 0);
  }
  const mappings = [];
  for (const n of a.nodes) {
    const parent = a.nodes[n.parent],
      k =
        kind(parent || { attr: {} }) === "Tabs" && n.action ? "Tabs" : kind(n);
    if (!k) continue;
    let m = parent;
    while (m && !region(m)) m = a.nodes[m.parent];
    const module = modules.find((x) => x.id === m?.id);
    const state = n.disabled ? "disabled" : n.selected ? "selected" : "default";
    const titles = search(k).filter(
      (t) => t.title.split(" ")[0].toLowerCase() === k.toLowerCase(),
    );
    const candidates = titles.map((t) => {
      const lib = library(t);
      const terms = t.title.split(" ").map(norm).filter(Boolean);
      const publishedFor=x=>{
        const local=masters.get(guid(x.symbolData?.symbolID));
        const pub=local?.publication;
        if(pub?.basis!=="published" || pub.page!==lib?.page.page_node_id)return null;
        const source=lib.rows.get(pub.id);
        if(!source || source.type!=="SYMBOL" || source.hidden)return null;
        return {...pub,hash:source.recordSha256,version:source.r.publishedVersion,localVersion:local.version,styles:styleReferences("components",source.r)};
      };
      const context = visible
        .filter(
          (x) =>
            (publishedFor(x) || terms.some((s) => norm(x.name).includes(s))) &&
            ["FRAME", "INSTANCE", "SYMBOL"].includes(x.type),
        )
        .map((x) => {
          const hits = treeWords.get(x.id) || [];
          const label=norm(n.label);
          const exact = !!label&&hits.includes(label);
          const termsFromSource=textValues(x);
          const field=termsFromSource.some(s=>s.length>=2 && label.replace(/^(搜索|查询|请选择|请输入)/,"")===s);
          const publication=publishedFor(x);
          const local=masters.get(guid(x.symbolData?.symbolID));
          const geometry = ratio(n.w, x.size?.x) * ratio(n.h, x.size?.y);
          const inModule =
            module?.candidates.some((y) => branches.get(y.id)?.has(x.id)) ||
            false;
          return {
            id: x.id,
            title: x.name,
            parent: guid(x.parentIndex?.guid),
            master: guid(x.symbolData?.symbolID),
            namespace: "drafts",
            type: x.type,
            componentKey: x.componentKey ?? null,
            size: x.size,
            exact,field,publication,
            sourceTerms:termsFromSource,
            status: local?.status || (x.type==="FRAME"?"frame-only":"unresolved"),
            styles:styleReferences("drafts",x),
            geometry,
            inModule,
            score: 5 * Number(exact) + 3 * Number(field) + geometry + Number(inModule) + Number(!!publication)*0.6,
          };
        })
        .sort((x, y) => y.score - x.score)
        .slice(0, 3);
      const pixel = a.png && n.visible ? sample(a.png, n) : null;
      const top=context[0];
      const conflicting=context.length>1 && Math.abs(context[0].score-context[1].score)<1e-6;
      const identified=top && !conflicting && (top.exact || top.field);
      const published=identified?top.publication:null;
      const spec=k==="Select"?selectionSpec(n,a.nodes):null;
      const options = variants(t)
        .filter(v=>!spec||matchesSelection({...v,family:lib?.rows.get(v.parent)?.name},spec))
        .map((v) => {
          const geometry = ratio(n.w, v.w) * ratio(n.h, v.h);
          const status =
            state === "disabled"
              ? /disabled[^,=]*=true|状态=disabled|状态=禁用/i.test(v.name)
              : state === "selected"
                ? /selected[^,=]*=true|状态=selected|状态=select 选中|状态=选中/i.test(v.name)
                : /normal|默认|default/i.test(v.name) &&
                  !/禁用=true/i.test(v.name);
          const radius = Number(v.radius) === parseFloat(n.style.borderRadius);
          const icon = n.children.some((i) => a.nodes[i].tag === "svg");
          const props = v.name.includes("图标=" + icon);
          const visual =
            v.fill && pixel
              ? 1 -
                Math.hypot(
                  ...["r", "g", "b"].map(
                    (key, i) => v.fill[key] - pixel[i] / 255,
                  ),
                ) /
                  Math.sqrt(3)
              : null;
          const spacing = v.gap != null && parseFloat(n.style.gap) === v.gap;
          const reference = v.id===published?.id;
          const score =
            (reference?16:0)+
            geometry * 4 +
            Number(status) +
            Number(radius) * 0.5 +
            Number(props) +
            (visual || 0) +
            Number(spacing) * 0.5;
          return {
            ...v,reference,
            visual,
            spacing,
            geometry,
            status,
            radiusMatch: radius,
            props,
            score,
          };
        })
        .sort((x, y) => y.score - x.score)
        .slice(0, 3);
      return {
        ...t,
        context,
        contextAmbiguous:conflicting,
        sourceEvidence:!identified?"unresolved":published?(published.differences.length?"publication-difference":"publication-consistent"):(top.type==="FRAME"?"frame-only":"context-only"),
        sourceBinding:published && (!spec || options.some(v=>v.id===published.id)) ? published : null,
        options,
        pixel,
        partition: lib?.page ?? null,
        variantCount: variants(t).length,
        ambiguous: conflicting || options.length > 1 && options[0].score === options[1].score,
        detailAvailable: !!lib?.rows.size,
        implementation: supported.includes(k.toLowerCase())
          ? k.toLowerCase()
          : null,
        confidence:identified && options.length ? "candidate" : "insufficient",
        approval: "unverified",
      };
    });
    const row = {
      id: n.id,
      parent: n.parent,
      module: m?.id,
      kind: k,
      state,
      label: n.label,
      props: {
        ...(k==="Select"?{selection:selectionSpec(n,a.nodes)}:{}),
        value: n.value,
        options: n.options,
        placeholder: n.attr.placeholder,
        disabled: n.disabled,
      },
      styleRef: "source-ast.json#/nodes/" + n.id + "/style",
      events: n.action
        ? [
            n.tag === "select"
              ? "change"
              : n.tag === "input"
                ? "input"
                : "click",
          ]
        : [],
      candidates,
      decision: "pending",
    };
    row.reason = !best
      ? "page unresolved"
      : !titles.length
        ? "no title"
        : !candidates[0].context.length
          ? "no instance evidence"
          : !candidates[0].options.length
            ? "no symbol evidence"
            : candidates[0].contextAmbiguous
              ? "ambiguous instance"
              : candidates[0].sourceBinding?.differences.length
                ? "published variant differs from local copy"
                : candidates[0].sourceEvidence==="frame-only"?"frame without component identity":"variant or approval unresolved";
    mappings.push(row);
  }
  return { page: best, modules, mappings };
}
const treeWords = new Map(),
  branches = new Map();
export function prepare(tree) {
  treeWords.clear();
  branches.clear();
  const map = new Map(tree.map((x) => [x.id, x]));
  const visible=new Set(visibleTree(tree).map(n=>n.id));
  for (const n of tree) {
    const descendants = walk(n, map).filter(n=>visible.has(n.id));
    branches.set(n.id, new Set(descendants.map((x) => x.id)));
    treeWords.set(n.id, [
      ...new Set(
        descendants.flatMap(textValues),
      ),
    ]);
  }
}
