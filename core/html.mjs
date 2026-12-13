import { sharedStyle } from "./html-renderer.mjs";
import { describe } from "../packages/shared/model.mjs";
import { compileRequest } from "./compile.mjs";
import { createHash } from "node:crypto";

export const sha = (s) => createHash("sha256").update(s).digest("hex");
export function bind(plan, a, review) {
  let reviewed = new Map();
  if (review) {
    const { request, catalog, approvals, mappings } = review;
    if (
      !plan.page ||
      request.layout.nodeId !== plan.page.id ||
      request.layout.namespace !== "drafts" ||
      review.pageHash !== plan.page.sha256
    )
      throw Error("review page mismatch");
    const c = compileRequest(
      { ...request, outputs: ["html"] },
      catalog,
      approvals,
      mappings,
    );
    if (!c.ready) throw Error(JSON.stringify(c.blockers));
    function collect(n) {
      if (n.source) reviewed.set(n.id, n);
      n.children?.forEach(collect);
    }
    c.outputs.web.components.forEach(collect);
  }
  const bindings = [];
  for (const m of plan.mappings) {
    const n = a.nodes[m.id],
      t = m.candidates[0],
      r = reviewed.get("dom-" + m.id);
    if (!t?.implementation || !t.detailAvailable || !plan.page) continue;
    const ctx = t.context[0];
    if(!ctx || (!r && (t.contextAmbiguous || !(ctx.exact || ctx.field))))continue;
    if (
      !["button", "input", "select"].includes(n.tag) ||
      !["select", "button", "search", "input", "link"].includes(
        t.implementation,
      ) ||
      n.disabled
    )
      continue;
    if (n.tag === "button" && !ctx.exact) continue;
    const props = {
      ...m.props,
      label: m.label,
      variant: n.attr.class?.includes("primary") ? "primary" : "secondary",
    };
    if (r) {
      const [namespace, id] = JSON.parse(r.source);
      const source = t.options.find((v) => v.id === id);
      if (
        namespace !== "components" ||
        r.kind !== t.implementation ||
        !source?.recordSha256 ||
        review.recordHashes?.[id] !== source.recordSha256 ||
        review.instances?.[m.id] !== ctx.id
      )
        throw Error("reviewed source mismatch");
      m.decision = "reviewed";
      m.reason = "compiled";
      t.approval = "approved";
    }
    const spec = describe(
      r || { id: "dom-" + n.id, kind: t.implementation, props },
    );
    if (spec.tag !== n.tag) throw Error("incompatible DOM");
    if (
      r &&
      ((r.props.label !== undefined && r.props.label !== m.label) ||
        ("disabled" in spec.attrs && !!n.disabled !== spec.attrs.disabled))
    )
      throw Error("reviewed business properties mismatch");
    const attrs = Object.fromEntries(
      Object.entries(spec.attrs).filter(
        ([k, v]) =>
          typeof v === "string" &&
          [
            "class",
            "data-variant",
            "data-yl-id",
            "data-source",
            "placeholder",
          ].includes(k),
      ),
    );
    bindings.push({
      id: n.id,
      tag: n.tag,
      label: n.label,
      attrs,
      options:
        spec.tag === "select"
          ? spec.children.map((c) => [c.attrs.value, c.children[0]])
          : undefined,
      context: ctx.id,
      title: t.node_id,
      evidence:t.sourceEvidence,
      sourceVariant: r?JSON.parse(r.source)[1]:t.sourceEvidence==="publication-consistent"?t.sourceBinding.id:null,
      reviewed: !!r,
    });
    m.binding = bindings.at(-1);
  }
  if (reviewed.size !== bindings.filter((x) => x.reviewed).length)
    throw Error("unplaced reviewed binding");
  return bindings;
}
// Preserve framework-owned children, handlers, form values and focus.
function hydrate(list) {
  const els = [...document.body.querySelectorAll("*:not(script):not(style)")];
  for (const b of list) {
    const e = els[b.id];
    if (e?.localName !== b.tag) continue;
    const label =
      e.getAttribute("aria-label") ||
      e.title ||
      e.placeholder ||
      e.innerText?.trim().slice(0, 100);
    if (label !== b.label) continue;
    if (
      b.options &&
      JSON.stringify(b.options) !==
        JSON.stringify([...e.options].map((o) => [o.value, o.label]))
    )
      continue;
    if (!e.classList.contains(b.attrs.class)) e.classList.add(b.attrs.class);
    for (const [k, v] of Object.entries(b.attrs))
      if (k !== "class") e.setAttribute(k, v);
    e.dataset.ylContext = b.context;
    e.dataset.ylTitle = b.title;
    if(b.evidence)e.dataset.ylEvidence=b.evidence;
    if(b.sourceVariant)e.dataset.ylVariant=b.sourceVariant;
    e.dataset.ylStatus = b.reviewed ? "reviewed" : "preview";
  }
}
export function render(html, bindings) {
  const css = sharedStyle();
  const payload = JSON.stringify(bindings).replaceAll("<", "\\u003c");
  const js =
    "const apply=()=>(" +
    hydrate.toString() +
    ")(" +
    payload +
    ");apply();new MutationObserver(apply).observe(document.body,{childList:true,subtree:true});";
  const pos = html.toLowerCase().lastIndexOf("</body>");
  if (pos < 0) throw Error("expected complete HTML");
  return (
    html.slice(0, pos) +
    "<style data-yl-tokens>" +
    css +
    '</style><script type="module">' +
    js +
    "</script>" +
    html.slice(pos)
  );
}
