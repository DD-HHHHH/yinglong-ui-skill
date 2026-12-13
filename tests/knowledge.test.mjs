import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { library } from "../core/library.mjs";
import { search } from "../core/prototype.mjs";
import { ensureLibrary } from "../tools/prototype-source.mjs";
import { chromium } from "@playwright/test";
import { pathToFileURL } from "node:url";
import path from "node:path";
test("portable catalog resolves all title and frame targets without private exports", () => {
  const data = JSON.parse(fs.readFileSync("knowledge/catalog.json"));
  assert.equal(ensureLibrary().format, "repository-layers");
  const rows = data.components.filter((x) => x.target);
  assert.equal(rows.length, 64);
  assert.equal(
    rows.reduce((s, x) => s + x.rows, 0),
    92584,
  );
  for (const row of rows) {
    const target = search(row.target).find((t) => t.node_id === row.target);
    assert.equal(target.title, row.targetTitle);
    const lib = library(target);
    assert.equal(lib.rows.size, row.rows);
    assert.equal(lib.rows.get(row.target).name.trim(), target.title.trim());
  }
});
test("normal Button has source-specific hover transition and correct parent", () => {
  const item = library(search("30382:113576")[0]).rows.get("22709:33461");
  assert.equal(item.parent, "22709:32356");
  assert.ok(
    item.r.prototypeInteractions.some(
      (i) =>
        i.event.interactionType === "ON_HOVER" &&
        i.actions.some((x) => x.transitionNodeID.localID === 33389),
    ),
  );
});
test(
  "offline sample switches real state images and page queries",
  { skip: !process.env.YL_SAMPLE_TEST },
  async () => {
    const browser = await chromium.launch({
      channel: process.env.YL_BROWSER || "chrome",
    });
    try {
      const page = await browser.newPage({
        viewport: { width: 1260, height: 980 },
        offline: true,
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("requestfailed", (r) => errors.push(r.url()));
      await page.goto(pathToFileURL(path.resolve("knowledge/index.html")).href);
      assert.ok(
        await page.evaluate(() =>
          [...document.images].every(
            (i) => i.hidden || (i.complete && i.naturalWidth),
          ),
        ),
      );
      assert.equal(await page.locator("#board rect").count(), 132);
      const face = page.locator("#face");
      await face.hover();
      assert.equal(await face.getAttribute("src"), "22709-33389.png");
      await page.mouse.down();
      assert.equal(await face.getAttribute("src"), "22709-33317.png");
      await page.mouse.up();
      await page.locator("#lock").check();
      assert.equal(await face.getAttribute("src"), "22709-33245.png");
      await page.getByText("任务概览", { exact: true }).click();
      assert.match(await page.locator("#query").innerText(), /108922:390940/);
      assert.equal(await page.locator("#board rect").count(), 109);
      assert.deepEqual(errors, []);
      if (process.env.YL_DEMO_SHOT)
        await page.screenshot({
          path: process.env.YL_DEMO_SHOT,
          fullPage: true,
        });
    } finally {
      await browser.close();
    }
  },
);
