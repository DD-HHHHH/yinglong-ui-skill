// Read the current title-selected partition, retaining support for legacy private exports.
import fs from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
const guid = (g) => g && g.sessionID + ":" + g.localID;
import { records, parseRecord, styleReferences } from "./current-layers.mjs";
export { parseRecord };
const cache = new Map();
export function library(
  t,
  dir = process.env.YL_LINKED_PAGES || ".private/linked-pages",
) {
  const useBundled =
    !process.env.YL_LINKED_PAGES &&
    dir === ".private/linked-pages" &&
    fs.existsSync("knowledge/catalog.json");
  const index = useBundled
    ? "knowledge/catalog.json"
    : path.join(dir, "index.json");
  if (!fs.existsSync(index)) return null;
  const k = path.resolve(dir) + "#" + t.node_id;
  if (cache.has(k)) return cache.get(k);
  const data = JSON.parse(fs.readFileSync(index, "utf8"));
  const pages = (
    useBundled
      ? data.components
          .filter((x) => x.target === t.node_id)
          .map((x) => ({
            title: x.targetTitle,
            target_node_id: x.target,
            page_node_id: x.page,
            nodes_file: x.file,
            node_count: x.rows,
            sha256: x.sha256,
          }))
      : data.pages
  ).filter((x) => x.target_node_id === t.node_id && x.title === t.title);
  if (pages.length !== 1 || data.source.figma_file_key !== t.source_file_key)
    throw Error("library identity mismatch " + t.title);
  const p = pages[0],
    file = useBundled ? p.nodes_file : path.join(dir, p.nodes_file);
  const binary = fs.readFileSync(file);
  function* prior(){
    for(const line of gunzipSync(binary).toString().trimEnd().split(/\r?\n/)){
      const item=parseRecord(line);
      yield {r:item.record, id:item.id, recordSha256:createHash("sha256").update(line).digest("hex")};
    }
  }
  const rows = new Map();
  for(const entry of (useBundled ? records(file,binary) : prior())){
    const {r,recordSha256,revision}=entry;
    const id=useBundled?r.id:entry.id;
    if (rows.has(id) || guid(r.guid) !== id)
      throw Error("invalid identity " + id);
    rows.set(id, {
      id,
      parent: guid(r.parentIndex?.guid),
      name: r.name,
      type: r.type,
      recordSha256,revision,
      children: [],
      r,
    });
  }
  if (
    rows.size !== p.node_count ||
    !rows.has(t.node_id) ||
    !rows.has(p.page_node_id)
  )
    throw Error("incomplete partition");
  for (const row of rows.values())
    if (row.id !== p.page_node_id) {
      const parent = rows.get(row.parent);
      if (!parent) throw Error("missing parent " + row.id);
      parent.children.push(row.id);
    }
  if (useBundled)
    for (const node of rows.values()) {
      const expected = new Set(node.children);
      if (
        node.r.children.length !== expected.size ||
        node.r.children.some((id) => !expected.delete(id))
      )
        throw Error("child order source inconsistent " + node.id);
      node.children = node.r.children;
    }
  const seen = new Set();
  function visit(id, hidden = false) {
    const node = rows.get(id);
    if (seen.has(id)) throw Error("cyclic subtree");
    seen.add(id);
    node.hidden =
      hidden ||
      node.r.visible === false ||
      !!node.r.isSoftDeleted ||
      node.r.phase === "REMOVED";
    for (const child of node.children) visit(child, node.hidden);
  }
  visit(p.page_node_id);
  if (seen.size !== rows.size) throw Error("disconnected partition");
  const symbols = [...rows.values()]
    .filter((n) => n.type === "SYMBOL" && !n.hidden)
    .map(({ id, parent, name, recordSha256, r, children }) => ({
      id,
      parent,
      name: name || "",
      recordSha256,
      w: r.size?.x,
      h: r.size?.y,
      radius: r.cornerRadius,
      componentKey: r.componentKey || r.key,
      childCount: children.length,
      layout: r.stackMode,
      gap: r.stackSpacing,
      interactionKeys: Object.keys(r).filter((x) =>
        /interaction|prototype|transition|reaction/i.test(x),
      ),
      properties: r.componentPropertyDefinitions || r.componentPropDefs,
      variantValues: r.variantPropSpecs,
      styleBindings: Object.fromEntries(
        Object.entries(r).filter(([k]) => k.startsWith("styleId")),
      ),
      fill: r.fillPaints?.find((f) => f.type === "SOLID" && f.visible !== false)
        ?.color,
    }));
  const result = { page: p, rows, symbols };
  cache.set(k, result);
  return result;
}
export function describeSource(t, id) {
  const lib = library(t);
  if (!lib) return null;
  const nodes = [];
  function visit(i) {
    const { r, children, ...info } = lib.rows.get(i);
    nodes.push({
      ...info,
      children,
      styles:styleReferences("components",r),
      variants:r.variantPropSpecs,
      interactions:r.prototypeInteractions,
      fields: Object.fromEntries(
        Object.entries(r).filter(([key]) =>
          /size|stack|padding|component|prototype|interaction|transition|styleId|paint|radius|symbolData|boundVariable|font/i.test(
            key,
          ),
        ),
      ),
    });
    children.forEach(visit);
  }
  visit(id);
  return nodes;
}
