import {inspectSelections} from "../core/selection.mjs";
import {chromium} from "@playwright/test";
import {probe} from "./probes.mjs";
import path from "node:path";
import fs from "node:fs";
import {pathToFileURL} from "node:url";
import {createHash} from "node:crypto";
const out=process.argv[2], sample=process.argv[3]||path.join(out,"design.html");
const file=(n)=>path.join(out,n), save=(n,o)=>fs.writeFileSync(file(n+".json"),JSON.stringify(o,null,2)),read=n=>JSON.parse(fs.readFileSync(file(n+".json")));
const browser=await chromium.launch({channel:process.env.YL_BROWSER||"chrome"}).catch(()=>chromium.launch());
const report={sha256:createHash("sha256").update(fs.readFileSync(sample)).digest("hex"),errors:[],widths:[],interactions:[]};
const url=pathToFileURL(path.resolve(sample)).href;
try{
  const p=await browser.newPage({offline:true,viewport:{width:1921,height:1080},serviceWorkers:"block",acceptDownloads:false});
  p.on("pageerror",e=>report.errors.push(e.message.slice(0,150)));
  p.on("requestfailed",r=>report.errors.push(r.url().slice(0,90)));
  p.on("request",r=>{if(/^https?:/.test(r.url()))report.errors.push("external resource")});
  await p.goto(url);
  await p.locator(".task-table").waitFor({timeout:4000});
  await p.evaluate(()=>document.fonts.ready);
  const source=read("source-ast");
  for(const width of [1921,1440,1280,1139,1024,800,575,390,360]){
    await p.setViewportSize({width,height:width<600?880:1080});
    await p.waitForTimeout(90);
    const view=await p.evaluate(()=>{
      const b=x=>document.querySelector(x)?.getBoundingClientRect();
      const table=b(".task-table"), view=b(".view-switch"), title=b("h1"), tabs=b(".main-tabs"),actions=b(".mining-page-title .view-tools");
      const controls=Array.from(document.querySelectorAll(".list-toolbar button,.list-toolbar select,.list-toolbar .search,.main-tabs button,.mining-page-title .button")).filter(e=>e.getBoundingClientRect().width);
      const overlap=[];
      for(const x of controls){
        const r=x.getBoundingClientRect();
        if(r.left<0 ||r.right>innerWidth+1)overlap.push(x.localName+" outside viewport");
        for(const y of controls){
          if(x===y||x.contains(y)||y.contains(x))continue;
          const s=y.getBoundingClientRect();
          if(Math.min(r.right,s.right)-Math.max(r.left,s.left)>1&&Math.min(r.bottom,s.bottom)-Math.max(r.top,s.top)>1)overlap.push(x.localName+" vs "+y.localName);
        }
      }
      const nodes=Array.from(document.body.querySelectorAll("*:not(script):not(style)"));
      return {width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,nodes:nodes.length,
        texts:nodes.map(e=>Array.from(e.childNodes).filter(n=>n.nodeType===3).map(n=>n.nodeValue).join("").trim()),
        traced:document.querySelectorAll("[data-yl-design-node]").length,icons:document.querySelectorAll("[data-yl-icon]").length,
        background:getComputedStyle(document.querySelector(".app-shell")).backgroundImage.includes('data:image/png'),
        tableX:table.x,tableY:table.y,tableWidth:table.width,toolbarY:view.y,headingY:title.y,tabsY:tabs.y,actionsY:actions.y,overlap};
    });
    if(width===1921){
      report.sameDom=source.nodes.every((s,i)=>s.tag && s.id===i)&&source.nodes.length===view.nodes;
      report.sameBusinessText=await p.evaluate(source=>Array.from(document.body.querySelectorAll("*:not(script):not(style)")).every((e,i)=>{
        const s=source[i];return e.localName===s.tag && (!s.options || JSON.stringify(s.options)===JSON.stringify([...e.options].map(o=>({value:o.value,label:o.label})))) && (e.value??null)===(s.value??null);
      }),source.nodes.map(({tag,options,value})=>({tag,options,value})));
    }
    delete view.texts;
    view.selection=await p.evaluate(inspectSelections);
    report.errors.push(...view.selection.errors);
    report.widths.push(view);
    if([1921,1440,1280,800,390].includes(width))await p.screenshot({path:file("design-"+width+".png"),animations:"disabled",fullPage:true});
  }
  await p.setViewportSize({width:1921,height:1080});
  if(!process.env.YL_QUICK){
    const original=read("source-interactions");
    const tests=await probe(p,source,file,save,"design");
    for(const t of tests)report.errors.push(...(t.selection?.errors||[]));
    report.interactions=original.map(s=>{
      const t=tests.find(r=>r.id===s.id);
      return {id:s.id,equal:!!t&&!t.error&&!s.error&&s.before===t.before && s.after===t.after,changed:t?.changed,error:t?.error,rows:t?.rows};
    });
  }
  report.pass=report.sameDom && report.sameBusinessText&&!report.errors.length && report.widths.every(v=>!v.overflow && !v.overlap.length&&v.background&&v.traced&&v.icons) && report.interactions.every(i=>i.equal);
  save("design-qa",report);
  console.log(JSON.stringify({pass:report.pass,dom:report.sameDom,business:report.sameBusinessText,errors:report.errors,widths:report.widths.map(w=>[w.width,w.overflow,w.overlap.length,w.traced]),replays:report.interactions.length,fail:report.interactions.filter(i=>!i.equal).map(i=>i.id)}));
  if(!report.pass)process.exitCode=1;
}finally{await browser.close()}

