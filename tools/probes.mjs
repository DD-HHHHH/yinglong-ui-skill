import {inspectSelections} from "../core/selection.mjs";
import { createHash } from "node:crypto";
export async function probe(page, a, dir, save, phase, snapshot) {
  const start = page.url(),
    cases = [],
    seen = new Set();
  for (const n of a.nodes.filter((n) => n.action && n.visible && !n.disabled)) {
    const label = n.label || "",
      key = n.tag + " " + label.replace(/[\d-]+/g, "#") + " " + n.attr.class + (n.role==="combobox"||n.attr["aria-haspopup"]?"#"+n.id:"");
    if (
      !label ||
      seen.has(key) ||
      /删除|复制|保存|提交|发布|确认|导出|上传/.test(label) ||
      n.tag === "a"
    )
      continue;
    const picker=n.role==="combobox" || ["listbox","menu"].includes(n.attr["aria-haspopup"]);
    if (!picker && !["button", "summary", "input", "select"].includes(n.tag)) continue;
    if (!picker && n.tag === "input" && !/搜索|查询|search/i.test(label)) continue;
    seen.add(key);
    cases.push(n);
  }
  const state = () =>
    page.evaluate(() => ({
      text: document.body.innerText,
      hash: location.hash,
      rows: document.querySelectorAll("tbody tr").length,
      controls: [
        ...document.querySelectorAll(
          "input,select,details,[aria-selected],[aria-expanded],button.active",
        ),
      ].map((x) => [
        x.localName,
        x.value,
        x.open,
        x.checked,
        x.getAttribute("aria-selected"),
        x.getAttribute("aria-expanded"),
        x.innerText?.slice(0, 20),
      ]),
      overlays: [
        ...document.querySelectorAll(
          "dialog,[role=dialog],.drawer,.modal,.popover",
        ),
      ].map((x) => x.className),
    }));
  const hash = (x) =>
    createHash("sha256").update(JSON.stringify(x)).digest("hex");
  const results = [];
  for (const n of cases) {
    const combo=n.role==="combobox"||n.attr["aria-haspopup"]==="listbox";
    const row = {
      id: n.id,
      label: n.label,
      action:
        n.tag === "select" ? "select" : n.tag === "input" && !combo ? "fill" : "click",
    };
    try {
      await page.evaluate(() => {
        localStorage.clear();
        sessionStorage.clear();
      });
      await page.goto("about:blank");
      await page.goto(start);
      await page.waitForTimeout(90);
      const el = page.locator("body *:not(script):not(style)").nth(n.id);
      if (
        !(await el.evaluate(
          (e, n) =>
            e.localName === n.tag &&
            (e.getAttribute("aria-label") ||
              e.title ||
              e.placeholder ||
              e.innerText?.trim().slice(0, 100)) === n.label,
          n,
        ))
      )
        throw Error("DOM changed");
      const before = await state();
      if (n.tag === "input" && !combo) await el.fill("YL-QA-000", { timeout: 1200 });
      else if (n.tag === "select")
        await el.selectOption({ index: 1 }, { timeout: 1200 });
      else await el.click({ timeout: 1200 });
      await page.waitForTimeout(270);
      const after = await state();
      row.selection=await page.evaluate(inspectSelections);
      Object.assign(row, {
        changed: hash(before) !== hash(after),
        contentChanged: before.text !== after.text,
        before: hash(before),
        after: hash(after),
        rows: after.rows,
        overlays: after.overlays,
        added: after.text
          .split("\n")
          .filter((t) => !before.text.includes(t))
          .slice(0, 24),
      });
      if (row.changed) {
        await page.screenshot({
          path: dir(phase + "-action-" + n.id + ".png"),
          animations: "disabled",
        });
        if (snapshot) await snapshot(n.id);
      }
    } catch (e) {
      row.error = e.message.slice(0, 180);
    }
    results.push(row);
  }
  save(phase + "-interactions", results);
  return results;
}
