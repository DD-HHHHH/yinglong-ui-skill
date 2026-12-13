/**
 * Private, offline browser journey inventory for trusted Arena prototypes.
 * Do not run on untrusted files. No source data enters the repository or any service.
 */
import {chromium} from "@playwright/test";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {resolve,join} from "node:path";
import {journeys} from "./mining-journeys.mjs";

const [input,dir,phase="source",widthArg="1921"]=process.argv.slice(2);
if(!input||!dir||!["source","design"].includes(phase)||!Number.isInteger(Number(widthArg)))throw new Error("input.html out source|design [width]");
const url=pathToFileURL(resolve(input)).href, out=resolve(dir),width=Number(widthArg), height=width<580?850:1080;
const hash=v=>createHash("sha256").update(v).digest("hex");
const which=process.env.YL_CASES?new RegExp(process.env.YL_CASES):null;
const suffix=(which?"-partial":"")+(width===1921?"":"-"+width), prefix=phase+"-journeys"+suffix;
const path=join(out,prefix);
const before=join(out,"source-journeys"+(width===1921?"":"-"+width)+".json");
const expected=phase==="design"&&existsSync(before)?JSON.parse(readFileSync(before)):null;
const compare=new Map((expected?.steps||[]).map(s=>[s.key,s]));
const report={width,phase,sha256:hash(readFileSync(input)),scenarios:[],steps:[],errors:[],unmatched:[],failed:[],downloads:[],screens:[],changed:[],routes:[],disabled:[],inactive:[],popups:[]};
const seen=new Set(), disabled=new Set(), clicked=new Set(), active=new Set();
const save=()=>writeFileSync(path+".json",JSON.stringify(report,null,2));
mkdirSync(path,{recursive:true});
const browser=await chromium.launch({channel:process.env.YL_BROWSER||"chrome"}).catch(()=>chromium.launch());
try {
  const page=await browser.newPage({viewport:{width,height},offline:true,acceptDownloads:false,serviceWorkers:"block",timezoneId:"Asia/Shanghai",locale:"zh-CN"});
  page.setDefaultTimeout(2000);
  let key,current,s,action,seq;
  page.on("pageerror",e=>report.errors.push([key,e.message.slice(0,150)]));
  page.on("request",r=>{if(!/^(file:|blob:|data:|about:)/i.test(r.url()))report.errors.push([key,"network request blocked"]);});
  page.on("download",d=>{report.downloads.push([key,d.suggestedFilename()]);d.cancel().catch(()=>{});});
  page.on("popup",p=>{report.popups.push(key);p.close().catch(()=>{});});
  page.on("dialog",async d=>{report.popups.push([key,d.type()]);await d.dismiss();});
  await page.route("**/*",r=>r.request().url().split("#")[0]===url?r.continue():r.abort());
  await page.clock.setFixedTime(new Date("2026-12-01T03:15:30.000Z"));
  // Determinism only in isolated QA. Never replace randomness, storage or the clipboard in delivered HTML.
  await page.addInitScript(()=>{
    let seed=173;
    Math.random=()=>((seed=seed*16807%2147483647)-1)/2147483646;
    Object.defineProperty(crypto,"randomUUID",{value:()=>Array.from({length:32},(_,i)=>([8,12,16,20].includes(i)?"-":"")+Math.floor(Math.random()*16).toString(16)).join("")});
    Object.defineProperty(navigator,"clipboard",{value:{writeText:async text=>{window.__qaCopy=String(text);}}});
  });
  const f=async(name,route,fn)=>{
    if(which&&!which.test(name))return;
    current={name,route};report.scenarios.push(current);seq=0;key=name+"/0";action="打开 "+route;
    try{
      if(page.url().startsWith("file:"))await page.evaluate(()=>{localStorage.clear();sessionStorage.clear()});
      await page.goto("about:blank");
      await page.goto(url+"#/"+route);
      await page.locator("#root .app-shell").waitFor({timeout:5000});
      await snap();
      await fn();
      current.pass=true;
    }catch(e){
      current.pass=false;
      const reason=e.message.replace(/\u001b\[\d+m/g,"").slice(0,350);
      report.failed.push({key,action,route:page.url().split("#")[1],reason});
      console.log("FAIL",key,action,reason.slice(0,100));
      await shot("failure-"+name).catch(()=>{});
    }
    current.operations=seq;
    save();
  };
  const shot=async name=>{
    if(process.env.YL_NO_SHOTS)return;
    if(!/^[a-z0-9_-]+$/i.test(name))throw Error("invalid shot label");
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:join(path,name+".png"),animations:"disabled"});
    report.screens.push({key,name});
  };
  const snap=async (op)=>{
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    const data=await page.evaluate(()=>{
      const visible=x=>x.getClientRects().length>0&&getComputedStyle(x).visibility!=="hidden"&&(!x.closest('details:not([open])')||x.closest("summary"));
      const root=document.getElementById("root");
      const layers=[...root.querySelectorAll("dialog,.dialog,[role=dialog]")].filter(visible);
      const area=document.activeElement?.closest('dialog[open]')||layers.at(-1)||root.querySelector("main .content")||root;
      const value=x=>x.tagName==="SELECT"?Array.from(x.options).map(y=>[y.value,y.label,y.selected]):[x.type==="file"?x.files[0]?.name:x.value,x.checked,x.open,x.disabled,x.getAttribute("aria-expanded"),x.getAttribute("aria-pressed"),x.getAttribute("aria-current"),x.classList.contains("active")];
      const nodes=[...root.querySelectorAll("*")].filter(x=>!x.closest("[data-yl-only],.toast,style,script,svg")&&!x.closest("[hidden]"));
      const text=x=>Array.from(x.childNodes).filter(n=>n.nodeType===3).map(n=>n.nodeValue.trim()).join("").trim();
      const sig=el=>[el.tagName,el.type,el.getAttribute("aria-label")||el.placeholder||el.getAttribute("title")||(el.tagName==="SELECT"?el.options[0]?.text:el.innerText?.trim())||el.closest("label")?.innerText||el.className].join("/").replace(/\d+/g,"#").replace(/\s+/g," ").slice(0,70);
      const controls=nodes.filter(x=>area.contains(x)&&x.matches("button,summary,a,input,select,textarea,[role=button]")&&visible(x));
      const body=nodes.map(x=>[x.localName,text(x),x.matches("a,input,select,textarea,button,details")?value(x):null,x.matches("img")?[x.naturalWidth,x.naturalHeight]:null]);
      const visual=[...area.querySelectorAll("h1,h2,h3,h4,th,.section-head,.tabs,.field>span,summary")].filter(visible);
      const sections=[...new Set(visual.map(x=>x.innerText.trim().slice(0,70)).filter(Boolean))];
      const classes=[...new Set([area,...nodes.filter(x=>area.contains(x)&&x.className&&visible(x))].flatMap(x=>[...x.classList]))];
      const scopes=[...new Set([...root.querySelectorAll("[data-yl-design-node]")].filter(x=>area.contains(x)&&visible(x)).map(x=>x.dataset.ylDesignNode))];
      const b=area.getBoundingClientRect();
      return {route:location.hash,scroll:document.documentElement.scrollWidth-innerWidth,frame:[b.x,b.y,b.width,b.height].map(Math.round),
        body,sections,classes,scopes,dialog:layers.length,actions:[...new Set(controls.filter(x=>!x.disabled&&!x.readOnly).map(sig))],
        disabled:[...new Set(controls.filter(x=>x.disabled||x.readOnly).map(sig))],copy:window.__qaCopy||"",toasts:root.querySelector(".toast")?.textContent,
        links:[...root.querySelectorAll(".sidebar-nav .inactive")].map(x=>x.title),
        rows:[...area.querySelectorAll("tbody tr")].filter(visible).length,
        notes:[...area.querySelectorAll('.form-error,.empty,[role="alert"]')].filter(visible).map(x=>x.innerText.slice(0,90)),
        broken:[...root.querySelectorAll("img")].filter(x=>x.complete&&!x.naturalWidth).length};
    });
    const fingerprint=hash(JSON.stringify([data.route,data.body,data.copy]));
    const baseline=compare.get(key);
    if(baseline && (baseline.fingerprint!==fingerprint||baseline.action!==action||baseline.route!==data.route)){
      report.changed.push({key,action,previous:baseline.route,current:data.route,before:baseline.fingerprint,after:fingerprint});
    }
    if(phase==="design"&&expected&&!baseline)report.unmatched.push(key);
    if(data.scroll>1||data.broken)report.errors.push([key,"overflow / missing images",data.scroll,data.broken]);
    data.actions.forEach(a=>active.add(a));data.disabled.forEach(a=>disabled.add(a));seen.add(data.route);
    if(op)clicked.add(op);
    if(data.links.length)report.inactive=data.links;
    if(process.env.YL_TRACE)writeFileSync(join(path,key.replace("/","_")+".json"),JSON.stringify(data.body));
    delete data.body;data.copy=hash(data.copy);delete data.links;
    s={key,action,op,fingerprint,...data};report.steps.push(s);
    return s;
  };
  const locate=(sel,n=0)=>(
    typeof sel!=="string"?sel:sel[0]===":"?page.locator(sel.slice(1)):
    sel[0]==="@"?page.getByLabel(sel.slice(1),{exact:true}):
    sel[0]==="%"?page.getByText(sel.slice(1),{exact:true}):
    sel[0]==="?"?page.getByRole("button",{name:new RegExp(sel.slice(1))}):
    page.getByRole("button",{name:sel,exact:true})
  ).filter({visible:true}).nth(n);
  const step=async (sel,n=0,mode="click",arg)=>{
    key=current.name+"/"+(++seq);action=mode+" "+String(sel)+" ["+n+"]";
    const el=locate(sel,n);
    const label=await el.evaluate(x=>[x.tagName,x.type,x.getAttribute("aria-label")||x.placeholder||x.getAttribute("title")||(x.tagName==="SELECT"?x.options[0]?.text:x.innerText?.trim())||x.closest("label")?.innerText||x.className].join("/").replace(/\d+/g,"#").replace(/\s+/g," ").slice(0,70));
    if(mode==="option")await el.selectOption({index:arg});
    else if(mode==="file")await el.setInputFiles({name:"offline-sample.csv",mimeType:"text/csv",buffer:Buffer.from("id\n1\n")});
    else if(mode==="key")await el.press(arg);
    else if(mode==="set")await el.fill(String(arg));
    else if(mode==="over")await el.hover();
    else if(mode==="focus")await el.focus();
    else await el.click();
    return snap(label);
  };
  const ensure=(ok,msg)=>{if(!ok)throw Error(msg||"state check failed");};
  await journeys({f,page,shot,step,locate,ensure,get:()=>s,width,
    click:(x,i)=>step(x,i),field:(x,v,i)=>step(x,i,"set",v),option:(x,v,i)=>step(x,i,"option",v),
    press:(x,k,i)=>step(x,i,"key",k),has:async (x,n)=>locate(x,n).isVisible()});
  report.routes=[...seen];report.disabled=[...disabled];
  report.coverage={enabled:[...active],operated:[...clicked],unvisited:[...active].filter(x=>!clicked.has(x))};
  if(expected&&!which)for(const old of expected.steps)if(!report.steps.some(x=>x.key===old.key))report.unmatched.push(old.key);
  report.pass=report.scenarios.length>0&&!report.failed.length&&!report.changed.length&&!report.errors.length&&!report.unmatched.length&&(phase==="source"||!!expected);
  save();
  console.log(prefix,JSON.stringify({scenarios:report.scenarios.length,steps:report.steps.length,routes:seen.size,screens:report.screens.length,errors:report.errors.length,failures:report.failed.length,changed:report.changed.length,unmatched:report.unmatched.length,pass:report.pass}));
  if(!report.pass)process.exitCode=1;
}finally{await browser.close()}

