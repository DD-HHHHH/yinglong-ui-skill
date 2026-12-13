import {chromium} from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {createHash} from "node:crypto";

const dir=process.argv[2], file=path.resolve(dir,"design.html");
const source=JSON.parse(fs.readFileSync(path.join(dir,"source-journeys.json")));
const report={sha256:createHash("sha256").update(fs.readFileSync(file)).digest("hex"),screens:[],errors:[]};
const browser=await chromium.launch({channel:process.env.YL_BROWSER||"chrome"}).catch(()=>chromium.launch());
try{
  const page=await browser.newPage({offline:true,serviceWorkers:"block",acceptDownloads:false});
  page.setDefaultTimeout(3500);
  page.on("pageerror",e=>report.errors.push(e.message.slice(0,100)));
  page.on("requestfailed",r=>report.errors.push(r.resourceType()+" failed"));
  const urls=new Set(["#/tasks","#/mine","#/mine/records","#/records","#/new","#/quick","#/rules","#/data-rules","#/definitions"]);
  for(const key of ["detail-empty/1","detail-results/1","replay/1","task-quick/1","task-edit/1"]){
    const state=source.steps.find(s=>s.key===key);
    if(!state)throw Error("missing "+key);
    urls.add(state.route);
    if(key==="detail-results/1")for(const x of ["rules","scene","imports"])urls.add(state.route+"/"+x);
  }
  const dest=path.join(dir,"viewports");
  fs.mkdirSync(dest,{recursive:true});
  for(const width of [1920,1440,1280,1024,800,390,360]){
    await page.setViewportSize({width,height:width>1700?1080:900});
    for(const route of urls){
      await page.goto(pathToFileURL(file).href+route);
      await page.waitForSelector("#root [data-yl-view]");
      await page.evaluate(()=>document.fonts.ready);
      await page.waitForTimeout(95);
      const data=await page.evaluate(()=>{
        const main=document.querySelector("main");
        const controls=[...main.querySelectorAll("button,input,select,summary,h1,.camera-tile")].filter(e=>{
          if(e.closest(".table-scroll,.task-flow,.replay-clip-list,[hidden],.vehicle-options"))return false;
          const r=e.getBoundingClientRect();
          return r.width>0&&r.height>0;
        });
        const outside=controls.filter(e=>{
          const r=e.getBoundingClientRect();return r.left< -1||r.right>innerWidth+1;
        }).map(e=>e.tagName+"."+e.className);
        const overlap=[];
        for(const x of controls.filter(x=>x.matches("button,select"))){
          const a=x.getBoundingClientRect();
          for(const y of controls){
            if(x===y||!y.matches("button,select")||!x.parentElement.contains(y)||x.contains(y)||y.contains(x))continue;
            const b=y.getBoundingClientRect();
            if(Math.min(a.width,b.width)>22&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>3&&
               Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>3)overlap.push([x.className,y.className]);
          }
        }
        return {route:location.hash,overflow:document.documentElement.scrollWidth-innerWidth,outside,overlap,
          linked:main.querySelectorAll("[data-yl-component-set]").length,
          found:!main.innerText.includes("找不到此页面")};
      });
      report.screens.push({width,...data});
      if(data.route!==route||!data.linked||!data.found||data.overflow>1||data.outside.length||data.overlap.length)report.errors.push([width,route]);
      if([1920,1440,390].includes(width))await page.screenshot({path:path.join(dest,width+"-"+String(report.screens.length)+".png"),animations:"disabled"});
      if(route.startsWith("#/task/")&&width>=1280){
        await page.locator("[data-yl-only=hide]").click();
        if(await page.locator(".task-workspace-info").isVisible())report.errors.push("close drawer");
        await page.locator("[data-yl-only=show]").click();
        if(!await page.locator(".task-workspace-info").isVisible())report.errors.push("open drawer");
      }
    }
  }
  report.pass=report.screens.length>0&&!report.errors.length;
  fs.writeFileSync(path.join(dir,"viewports.json"),JSON.stringify(report,null,2));
  console.log("Layout checks",report.screens.length,report.errors);
  if(!report.pass)process.exitCode=1;
}finally{await browser.close()}

