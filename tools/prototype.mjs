import { masters } from "../core/masters.mjs";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { PNG } from "pngjs";
const [input, out, review] = process.argv.slice(2);
if (!out)
  throw Error(
    "node tools/prototype.mjs input.html output-directory [review.json]",
  );
fs.mkdirSync(out, { recursive: true });
const file = (n) => path.join(out, n),
  save = (n, v) =>
    fs.writeFileSync(file(n + ".json"), JSON.stringify(v, null, 2));
const viewport = { width: 1921, height: 1080 };
const browser = await chromium
  .launch({ channel: process.env.YL_BROWSER || "chrome" })
  .catch((e) => {
    if (process.env.YL_BROWSER) throw e;
    return chromium.launch();
  });
async function open(f, errors) {
  const page = await browser.newPage({
    viewport,
    serviceWorkers: "block",
    acceptDownloads: false,
  });
  page
    .on("pageerror", (e) => errors.push(e.message))
    .on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
  page.on("requestfailed", (r) => errors.push(r.url().slice(0, 150)));
  await page.route(/^https?:/, (r) => r.abort());
  await page.goto(pathToFileURL(path.resolve(f)).href);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  return page;
}
async function scan(page, name, onlyData = false) {
  const data = await page.evaluate(() => {
    const els = [...document.body.querySelectorAll("*")].filter(
        (e) => !e.matches("script,style"),
      ),
      ids = new Map(els.map((e, i) => [e, i]));
    const rules = [];
    function visit(list) {
      for (const r of list) {
        if (r.media) rules.push(r.conditionText);
        if (r.cssRules) visit(r.cssRules);
      }
    }
    for (const sheet of document.styleSheets)
      try {
        visit(sheet.cssRules);
      } catch {
        rules.push("inaccessible");
      }
    const nodes = els.map((e, id) => {
      const s = getComputedStyle(e),
        { x, y, width: w, height: h } = e.getBoundingClientRect();
      const attr = Object.fromEntries(
        [...e.attributes].map((a) => [a.name, a.value]),
      );
      const style = Object.fromEntries(
        "display padding margin gap fontFamily fontSize fontWeight lineHeight color background backgroundColor border borderRadius boxShadow flex flexDirection gridTemplateColumns position overflow alignItems justifyContent visibility opacity cursor"
          .split(" ")
          .map((k) => [k, s[k]]),
      );
      const tag = e.localName,
        role = e.getAttribute("role"),
        text = [...e.childNodes]
          .filter((x) => x.nodeType === 3)
          .map((x) => x.textContent)
          .join("")
          .trim();
      const action =
        e.matches(
          "button,input,textarea,select,a,summary,[tabindex],[onclick],[role=tab],[role=button],[role=checkbox],[role=radio],[role=combobox],[role=option],[aria-haspopup=listbox],[aria-haspopup=menu]",
        ) ||
        (s.cursor === "pointer" &&
          getComputedStyle(e.parentElement).cursor !== "pointer");
      return {
        id,
        parent: ids.get(e.parentElement) ?? null,
        children: [...e.children]
          .map((c) => ids.get(c))
          .filter(Number.isInteger),
        tag,
        role,
        text,
        attr,
        style,
        x,
        y,
        w,
        h,
        action,
        visible: w * h > 0 && s.visibility === "visible" && s.opacity !== "0",
        label:
          e.getAttribute("aria-label") ||
          e.title?.toString?.() ||
          e.placeholder ||
          e.innerText?.trim().slice(0, 100) ||
          text,
        value: e.value,
        checked: e.checked,
        disabled: e.disabled || e.getAttribute("aria-disabled")==="true",
        selected: e.matches(
          ":checked,[aria-checked=true],[aria-selected=true],[aria-current=true],.active,.selected",
        ),
        options: e.options
          ? [...e.options].map((o) => ({ value: o.value, label: o.label }))
          : undefined,
      };
    });
    return {
      title: document.title,
      breakpoints: rules,
      nodes,
      resources: performance.getEntriesByType("resource").map((r) => r.name),
      body: document.body.innerText,
    };
  });
  if (onlyData) {
    save(name, data);
    return;
  }
  const png = PNG.sync.read(
    await page.screenshot({
      path: file(name + ".png"),
      fullPage: true,
      animations: "disabled",
    }),
  );
  save(name + "-ast", data);
  return { ...data, png };
}
import { probe } from "./probes.mjs";
import { ensureLibrary } from "./prototype-source.mjs";
import { library, describeSource } from "../core/library.mjs";
import { retrieve, plan, region, kind, search } from "../core/prototype.mjs";
import { bind, render, sha } from "../core/html.mjs";
import { compare } from "./visual.mjs";
try {
  const errors = [],
    page = await open(input, errors),
    a = await scan(page, "source");
  const actions = await probe(page, a, file, save, "source", (id) =>
    scan(page, "source-state-" + id, true),
  );
  const html = fs.readFileSync(input, "utf8");
  const manifest = {
    sha256: sha(html),
    viewport,
    title: a.title,
    breakpoints: a.breakpoints,
    columns: a.nodes.filter((n) => n.tag === "th").map((n) => n.label),
    regions: a.nodes.filter(region).map((n) => n.id),
    controls: a.nodes
      .filter((n) => n.action)
      .map((n) => ({
        id: n.id,
        label: n.label,
        kind: kind(n),
        type: n.attr.type,
        probe: actions.find((x) => x.id === n.id)?.changed ?? null,
      })),
    assets: a.nodes
      .filter(
        (n) =>
          ["img", "svg", "video", "canvas"].includes(n.tag) ||
          n.style.background.includes("url("),
      )
      .map((n) => n.id),
  };
  save("manifest", manifest);
  // Gate domain-specific traversal on a live prototype, before consulting any board.
  if (process.env.YL_COMPLETE === "1") {
    const classes = new Set(a.nodes.flatMap(n => (n.attr.class || "").split(/\s+/)));
    const shape = ["app-shell", "main-tabs", "task-table", "mining-page-title", "task-code-line"];
    const routes = ["task-workspace", "replay-page", "wizard-foot", "mining-config-menu"];
    const supported = shape.every(x => classes.has(x)) && routes.every(x => html.includes(x));
    save("scope", {supported, shape, routes, source:manifest.sha256});
    if (supported) {
      const run=spawnSync(process.execPath,["tools/arena-flows.mjs",input,out,"source"],{stdio:"inherit"});
      if (run.status !== 0) throw Error("Source journey gaps. Review source-journeys.json and adapt before rendering.");
    }
  }
  const result = retrieve(a, viewport),
    tree = result.trees.get(result.best?.id) || [];
  save("retrieval", {
    pages: result.pages,
    boards: result.boards,
    best: result.best,
  });
  save(
    "instances",
    tree.filter((x) => x.type === "INSTANCE"),
  );
  const symbols = await masters(tree);
  save("masters", symbols);
  const libraryStatus = ensureLibrary();
  save("library", libraryStatus);
  const p = plan(a, result, symbols);
  const states = actions
    .filter((x) => x.changed)
    .map((x) => {
      const state = JSON.parse(
        fs.readFileSync(file("source-state-" + x.id + ".json")),
      );
      const additions = state.nodes.filter(
        (n) =>
          n.visible &&
          !a.nodes.some(
            (y) =>
              y.visible &&
              y.tag === n.tag &&
              y.attr.class === n.attr.class &&
              y.attr["aria-expanded"] === n.attr["aria-expanded"] &&
              y.attr["aria-selected"] === n.attr["aria-selected"] &&
              y.label === n.label,
          ),
      );
      const contexts = retrieve({ ...state, title: a.title }, viewport);
      const statePlan=plan(state,contexts,contexts.best?.id===result.best?.id?symbols:[]);
      const entries = additions.filter((n) => region(n) || kind(n));
      const groups = [...new Set(entries.map(kind).filter(Boolean))];
      const linked = groups.map((term) => ({
        term,
        resources: search(term)
          .filter((t) => t.title.startsWith(term + " "))
          .map((t) => ({ ...t, partition: library(t)?.page ?? null })),
        ids: entries.filter((n) => kind(n) === term).map((n) => n.id),
      }));
      return {
        action: x.id,
        ast: "source-state-" + x.id + ".json",
        ranked: contexts.boards.slice(0, 3),
        added: entries.map((n) => ({
          id: n.id,
          parent: n.parent,
          label: n.label,
          kind: kind(n),
          candidates:statePlan.mappings.find(m=>m.id===n.id)?.candidates.map(t=>({title:t.title,target:t.node_id,context:t.context.map(c=>c.id),variants:t.options.map(v=>v.id),source:t.sourceBinding,approval:t.approval})),
          decision: "pending",
        })),
        linked,
      };
    });
  save("states", states);
  for (const m of p.mappings)
    for (const t of m.candidates)
      for (const c of t.context) {
        const origin = symbols.find((s) => s.id === c.master);
        c.masterStatus = origin?.status || "no-master";
        c.libraryBinding = c.publication?.basis==="published" && !c.publication.differences.length && (c.exact||c.field) && !t.contextAmbiguous?[c.publication.id]:[];
      }
  const evidence = {};
  for (const m of p.mappings)
    for (const t of m.candidates)
      for (const v of t.options) {
        if (!v.recordSha256 || Object.hasOwn(evidence, v.id)) continue;
        evidence[v.id] = describeSource(t, v.id);
      }
  save("component-evidence", evidence);
  const bundle = review ? JSON.parse(fs.readFileSync(review)) : null;
  if (bundle) {
    save("review-approvals", bundle.approvals);
    save("review-mappings", bundle.mappings);
    const validation = spawnSync(
      process.env.YL_PYTHON || "python3",
      [
        "tools/evidence.py",
        "--db",
        process.env.YL_CATALOG || ".private/catalog.sqlite",
        "verify",
        file("review-approvals.json"),
        file("review-mappings.json"),
      ],
      { encoding: "utf8" },
    );
    if (validation.status !== 0)
      throw Error(
        "Unverified review: " +
          (validation.stdout || validation.stderr || validation.error),
      );
  }
  if (bundle && bundle.inputHash !== manifest.sha256)
    throw Error("review input mismatch");
  let bindings = bind(p, a, bundle);
  const pending = p.mappings
    .filter((m) => m.decision === "pending")
    .map((m) => m.id);
  const writePlan = () => {
    save("mapping", p);
    save("design-plan", {
      source: manifest.sha256,
      tree: "source-ast.json",
      mapping: "mapping.json",
      page: result.best,
      regions: p.modules,
      bindings,
      actions,
      states: "states.json",
      tokens: "yinglong/assets/arena-tokens.css",
      pending,
      release: false,
    });
  };
  writePlan();
  const target = file("preview.html");
  if (path.resolve(input) === path.resolve(target))
    throw Error("would overwrite input");
  const build = async () => {
    fs.writeFileSync(target, render(html, bindings));
    const cp = await open(target, errors);
    return [cp, await scan(cp, "candidate")];
  };
  let [cp, b] = await build();
  const repairs = bindings.filter((x) => {
    const u = a.nodes[x.id],
      v = b.nodes[x.id];
    return (
      !x.reviewed && (!v || Math.abs(u.w - v.w) > 6 || Math.abs(u.h - v.h) > 6)
    );
  });
  if (repairs.length) {
    bindings = bindings.filter((x) => !repairs.includes(x));
    for (const x of repairs) {
      const m = p.mappings.find((y) => x.id === y.id);
      delete m.binding;
      m.reason = "preview removed: size deviation >6px";
    }
    writePlan();
    await cp.close();
    [cp, b] = await build();
  }
  const visual = compare(
    a,
    b,
    [...new Set([...manifest.regions, ...p.mappings.map((m) => m.id)])],
    file,
  );
  const mounted = bindings.filter(
    (x) => b.nodes[x.id]?.attr["data-yl-context"] === x.context,
  );
  const tokens = await cp.evaluate(() =>
    Object.fromEntries(
      [...getComputedStyle(document.documentElement)]
        .filter((k) => k.startsWith("--arena-"))
        .map((k) => [
          k,
          getComputedStyle(document.documentElement).getPropertyValue(k).trim(),
        ]),
    ),
  );
  const declared = Object.fromEntries(
    [
      ...fs
        .readFileSync("yinglong/assets/arena-tokens.css", "utf8")
        .matchAll(/(--arena-[\w-]+):\s*([^;]+);/g),
    ].map((m) => [m[1], m[2].trim()]),
  );
  const tokenDifferences = Object.keys(declared).filter(
    (k) =>
      tokens[k] !==
      declared[k].replace(
        /var\((--arena-[\w-]+)\)/g,
        (_, ref) => declared[ref],
      ),
  );
  const replay = await probe(cp, b, file, save, "candidate");
  const interactions = actions.map((x) => {
    const y = replay.find((z) => z.id === x.id);
    return {
      id: x.id,
      label: x.label,
      changed: x.changed,
      equal: !!x.after && x.after === y?.after && x.before === y.before,
      error: x.error || y?.error,
    };
  });
  const widths = [];
  for (const width of [1440, 800, 390]) {
    const pair = [];
    for (const [name, f] of [
      ["source", input],
      ["candidate", target],
    ]) {
      const p = await open(f, errors);
      await p.setViewportSize({ width, height: 900 });
      await p.waitForTimeout(150);
      await p.screenshot({
        path: file(name + "-" + width + ".png"),
        animations: "disabled",
      });
      pair.push(
        await p.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - innerWidth,
          body: document.body.innerText,
        })),
      );
      await p.close();
    }
    widths.push({
      width,
      overflow: pair.map((x) => x.overflow),
      sameText: pair[0].body === pair[1].body,
    });
  }
  const qa = {
    unresolvedMasters: symbols.filter((s) => s.status === "missing").length,
    widths,
    libraryStatus,
    visual,
    errors,
    tokens,
    tokenDifferences,
    repairs,
    interactions,
    mounted: mounted.length,
    expected: bindings.length,
    missingBindings: bindings.filter((x) => !mounted.includes(x)),
    nodes: [a.nodes.length, b.nodes.length],
    sameText: a.body === b.body,
    pending: pending.length,
    release: false,
    blockers: [
      "Figma visual review and full interaction evidence required",
      ...(!result.best ? ["page ambiguous"] : []),
    ],
  };
  save("qa", qa);
  console.log({
    best: p.page?.id,
    modules: p.modules.length,
    mappings: p.mappings.length,
    bindings: bindings.length,
    mounted: mounted.length,
    repairs: repairs.length,
    changed: visual.changed,
    text: qa.sameText,
    errors: errors.slice(0, 3),
    replay: interactions.filter((x) => x.equal).length,
    total: actions.length,
  });
} finally {
  await browser.close();
}
