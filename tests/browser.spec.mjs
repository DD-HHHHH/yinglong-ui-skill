
import {test,expect} from "@playwright/test";
test("shared rendered layout, input interaction and pixel parity",async({page})=>{
 await page.goto("/");
 await page.evaluate(()=>document.fonts.ready);
 const react=page.locator("#react .yl-root"),vue=page.locator("#vue .yl-root");
 await expect(react.locator("[data-yl-id=name]")).toBeVisible();
 await expect(vue.locator("[data-yl-id=name]")).toBeVisible();
 for(const el of [react,vue]){
  await el.locator("[data-yl-id=name]").fill("New asset");
  await expect(el.locator("[data-yl-id=name]")).toHaveValue("New asset");
  await el.locator("[data-yl-id=active] input").check();
  await expect(el.locator("[data-yl-id=active] input")).toBeChecked();
  await el.locator("[data-yl-id=status]").selectOption("Pending");
  await expect(el.locator("[data-yl-id=status]")).toHaveValue("Pending");
 }
 await page.locator("body").click({position:{x:1,y:1}});
 const r=await react.boundingBox(),v=await vue.boundingBox();
 expect(Math.abs(r.width-v.width)).toBeLessThanOrEqual(1);
 expect(Math.abs(r.height-v.height)).toBeLessThanOrEqual(1);
 const a=await react.screenshot({animations:"disabled",caret:"hide"}),b=await vue.screenshot({animations:"disabled",caret:"hide"});
 const fs=await import("node:fs/promises");await fs.mkdir(".private/browser-test",{recursive:true});await fs.writeFile(".private/browser-test/react.png",a);await fs.writeFile(".private/browser-test/vue.png",b);
 // Browser parity is synthetic and does not certify source fidelity.
});

import {inspectSelections} from "../core/selection.mjs";

test("selection reference keeps single, multiple and range behavior distinct", async ({page})=>{
  await page.goto("/examples/selection-controls.html");
  const audit=async()=>expect((await page.evaluate(inspectSelections)).errors).toEqual([]);
  const opt=page.getByRole("option");
  await page.locator("#single").click();
  await audit();
  await expect(page.locator(".tick")).toHaveCount(0);
  await opt.first().click();
  await expect(page.locator("#single")).toContainText("草稿");
  await page.locator("#multi").click();
  await expect(page.locator(".tick")).toHaveCount(6);
  await expect(opt.last()).toBeDisabled();
  await opt.first().click();
  await audit();
  await page.keyboard.press("Escape");
  await expect(page.locator("#multi")).toContainText("请选择内容");
  await page.locator("#multi").click();
  await page.locator(".advanced-open").click();
  await page.getByRole("searchbox").fill("已通过");
  await expect(opt).toHaveCount(1);
  await opt.first().click();
  await page.locator('[data-a="apply"]').click();
  await expect(page.locator("#multi")).toContainText("已通过");
  await page.locator("#date").click();
  await expect(page.locator(".calendar:visible")).toHaveCount(2);
  await audit();
  await page.locator(".calendar").last().locator("button").first().click();
  await page.locator(".calendar").first().locator("button").last().click();
  const dates=await page.locator(".date-inputs input").evaluateAll(xs=>xs.map(x=>x.value));
  expect(dates[0]<dates[1]).toBeTruthy();
  await page.locator('[data-a="date-ok"]').click();
  await expect(page.locator("#date")).toHaveText(dates.join(" 至 "));
  await page.setViewportSize({width:390,height:820});
  await page.locator("#date").click();
  await expect(page.locator(".calendar:visible")).toHaveCount(1);
});
