// Keep React in charge of business controls and application state.
const evidence=JSON.parse(document.getElementById("yl-evidence").textContent);
const root=document.getElementById("root");
const actions=new Map([["快捷挖掘","quick"],["编辑","edit"],["删除","delete"]]);
function annotate(el,ref) {
  if(!el||!ref)return;
  el.dataset.ylDesignNode=ref.id;
  if(ref.master)el.dataset.ylLocalMaster=ref.master;
  if(ref.publication?.basis==="published"&&!ref.publication.differences.length)el.dataset.ylPublication=ref.publication.id;
}
const number=t=>Number.parseFloat((t||"").replaceAll(",",""));
function detail(){
  const workspace=root.querySelector(".task-workspace");
  if(!workspace)return;
  const info=workspace.querySelector(".task-workspace-info");
  const metrics=workspace.querySelector(".result-metrics");
  if(metrics){
    const pct=number(metrics.lastElementChild.querySelector("strong")?.textContent);
    metrics.style.setProperty("--amount",(Number.isFinite(pct)?Math.min(100,Math.max(0,pct)):0)+"%");
  }
  const facts=info.querySelector(".info-block>.facts");
  if(facts){
    const fields=Object.fromEntries([...facts.children].map(el=>[el.querySelector("dt")?.textContent,el]));
    if(fields["需求描述"])fields["需求描述"].dataset.ylSpan="full";
    if(fields["完成量"]&&fields["需求量"]){
      const count=k=>number(fields[k].querySelector("dd").textContent);
      const target=count("需求量"),done=count("完成量");
      const progress=target>0&&Number.isFinite(done)?Math.min(100,100*done/target):null;
      for(const k of ["需求量","完成量"])fields[k].dataset.ylQuantity=k;
      const host=facts.parentElement;
      host.dataset.ylMeter=progress===null?"none":"true";
      if(progress!==null)host.style.setProperty("--amount",progress+"%");
    }
  }
  for(const el of root.querySelectorAll(".task-page-actions .button"))el.dataset.ylAction=actions.get(el.textContent.trim())||"";
  const header=root.querySelector(".task-page-title");
  if(!header.querySelector("[data-yl-only]")){
    // Standalone, accessible controls. They never change the task or the source field values.
    const toggle=(parent,label,icon,hidden)=>{
      const button=document.createElement("button");
      button.type="button";button.dataset.ylOnly=icon;button.title=label;
      button.setAttribute("aria-label",label);button.setAttribute("aria-controls","yl-task-info");
      button.onclick=()=>{
        workspace.classList.toggle("yl-folded",hidden);
        (hidden?header:info).querySelector("[data-yl-only]").focus({preventScroll:true});
      };
      parent.append(button);
    };
    info.id="yl-task-info";
    toggle(header,"展开任务信息","show",false);
    toggle(info.querySelector(".task-section-tabs"),"收起任务信息","hide",true);
  }
}
function applyReferences(){
  const page=root.querySelector(".app-shell");if(!page)return;
  const [view,tab]=location.hash.split("?")[0].slice(2).split("/");
  const kind=view==="mine"?(tab==="records"?"mine-records":"mine"):view==="task"?"detail":
    (view||"tasks")==="tasks"?(root.querySelector(".task-list .record-cards")?"cards":"tasks"):view;
  page.dataset.ylView=kind;
  const ref=evidence.screens[kind];
  if(ref)page.dataset.ylReference=ref.id;else delete page.dataset.ylReference;
  for(const [selector,e] of Object.entries(evidence.references)){
    for(const el of root.querySelectorAll(selector))annotate(el,e);
  }
  for(const e of Object.values(evidence.library)){
    for(const el of root.querySelectorAll(e.selector))el.dataset.ylComponentSet=e.id;
  }
  for(const [sel,key] of [
    [".task-workspace-info","overview"],[".mining-records","imports"],[".dialog:has(#import-form)","import"],
    [".dialog:has(#definition-form),.scene-fields","scenes"],[".dialog:has(.tag-group)","picker"],
    [".rule-form","labels"],[".replay-page","replay"],[".replay-review-tools","quality"],
    [".replay-playback-controls","media"],[".wizard:has(.interval)","quick"],[".wizard:has(.scene-config-nav)","scenes"],
    [".wizard:has(.steps button:nth-child(3).active)","confirm"]
  ])for(const el of root.querySelectorAll(sel))el.dataset.ylReference=evidence.screens[key].id;
  for(const el of root.querySelectorAll("dialog")){
    const t=el.querySelector("h2")?.textContent;
    if(t==="列设置"||t==="生成数据集")el.dataset.ylReference=evidence.screens[t==="列设置"?"columns":"dataset"].id;
  }
  for(const button of root.querySelectorAll(".task-table tbody .sticky-last .row-actions .link-button,.task-list .record-card .record-card-actions .row-actions .link-button")){
    const label=button.textContent.trim(),icon=actions.get(label);
    if(!icon){delete button.dataset.ylIcon;continue}
    button.dataset.ylIcon=icon;button.dataset.ylDesignNode=evidence.vectors[icon];
    button.setAttribute("aria-label",label);button.title=label;
  }
  detail();
}
applyReferences();
new MutationObserver(applyReferences).observe(root,{childList:true,subtree:true,characterData:true});
window.addEventListener("hashchange",applyReferences);

