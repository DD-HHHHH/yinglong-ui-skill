// Limit variant matching to the relevant component family and observed state.
// Unknown multiplicity is kept explicit for review, never guessed from the label.
export function controlKind(n) {
  const a=n.attr||{}, role=n.role||a.role, type=(a.type||"").toLowerCase();
  if (n.tag==="input" && type==="hidden") return;
  if (role==="radio" || role==="radiogroup" || n.tag==="input" && type==="radio") return "Radio";
  if (role==="checkbox" || n.tag==="input" && type==="checkbox") return "Checkbox";
  if (n.tag==="input" && ["date","datetime-local","month"].includes(type)) return "DatePicker";
  if (role==="tree" || role==="treeitem") return "Tree";
  if (role==="combobox" && a["aria-haspopup"]==="tree") return "Cascader";
  if (["combobox","listbox","option"].includes(role) || n.tag==="select" || n.tag==="option" || a["aria-haspopup"]==="listbox") return "Select";
  if (a["aria-haspopup"]==="menu" || role==="menu" || role==="menuitem") return "Dropdown";
}
export function selectionSpec(n,nodes=[]) {
  const attr=n.attr||{},role=n.role||attr.role;
  const part=role==="option"||n.tag==="option"?"option":role==="listbox"?"list":"field";
  let multiple=null;
  for(let v=n;v;v=nodes[v.parent]){
    const a=v.attr||{};
    const m=a["aria-multiselectable"]??a["data-multiple"];
    if(v.tag==="select"){multiple=Object.hasOwn(a,"multiple");break}
    if(m==="true"||m==="false"){multiple=m==="true";break}
    if(v.parent==null||part==="field"||v.role==="listbox")break;
  }
  const expanded=attr["aria-expanded"];
  return {part,multiple,expanded:expanded==null?null:expanded==="true"};
}
export function matchesSelection(v,spec) {
  const name=v.name||"";
  if(spec.part==="field"){
    if(!/multiple[^=,]*=(true|false)/i.test(name))return false;
    if(spec.expanded!=null&&!new RegExp("expand[^,=]*="+spec.expanded+"(?:,|$)","i").test(name))return false;
    return spec.multiple==null || new RegExp("multiple[^,=]*="+spec.multiple+"(?:,|$)","i").test(name);
  }
  const group=String(v.family||"");
  const valid=spec.part==="list"?/^item\/menu (?:multiOption|option)\//i:/^item\/(?:multiOption|selectOption)\//i;
  return valid.test(group)&&(spec.multiple==null||/multiOption/i.test(group)===spec.multiple);
}

// Self contained for Playwright page.evaluate. A component ID alone is not approval.
export function inspectSelections(){
  const errors=[], review=[];
  const visible=e=>e.getClientRects().length&&e.getBoundingClientRect().height>0&&getComputedStyle(e).visibility!=="hidden";
  const multi=new Set(["30818:109001","30818:109007","30829:115254","30818:109003","30818:109005"]);
  const single=new Set(["30818:108972","30818:108981","30829:115242","30818:108975","30818:108978"]);
  const fields=["30477:106258","30601:106922","30829:112821","30829:112833","30661:107725","30661:107773","30829:112857","30829:112869"];
  let rows=0, triggers=0;
  for(const e of document.querySelectorAll("[role=combobox],[role=option],[data-source],.popup")){
    if(!visible(e))continue;
    const id=e.dataset.source, role=e.getAttribute("role"),height=e.getBoundingClientRect().height;
    if(role==="combobox"||fields.includes(id)){
      triggers++;
      if(!fields.includes(id)){review.push("Check field source "+(id||e.getAttribute("aria-label")||"unknown"));continue}
      if(Math.abs(height-32)>1)errors.push(id+" medium field height "+height);
      if(e.hasAttribute("data-multiple")&&(fields.indexOf(id)>=4)!==(e.dataset.multiple==="true"))errors.push(id+" field cardinality");
      if(e.hasAttribute("aria-expanded")&&((fields.indexOf(id)%4>=2)!==(e.getAttribute("aria-expanded")==="true")))errors.push(id+" expanded state");
    }
    if(single.has(id)||multi.has(id)){
      rows++;
      const list=e.closest("[role=listbox]"),mode=list?.getAttribute("aria-multiselectable")??(list?"false":null);
      const checkbox=e.querySelector('input[type=checkbox],[role=checkbox],.tick.square');
      if(mode!==null && (mode==="true")!==multi.has(id))errors.push(id+" list cardinality");
      if(single.has(id)&&checkbox || multi.has(id)&&e.querySelector('.tick:not(.square),[role=radio],input[type=radio]'))errors.push(id+" wrong control");
      if(Math.abs(height-28)>1)errors.push(id+" medium option height "+height);
    } else if(role==="option")review.push("Check option source "+(id||"unknown"));
    if(e.matches('.popup,[role=listbox]')&&e.querySelector('input[type=radio],.picker-foot')&&e.querySelector('[role=option],.option'))review.push("Composite panel needs separate review");
    if(["37035:305074","37035:305079"].includes(id)||e.dataset.reference==="components/37035:305079"){
      const grids=e.matches(".calendar")?[e]:[...e.querySelectorAll(".calendar,[role=grid]")];
      if(innerWidth>580&&grids.filter(visible).length!==2)errors.push("Range panel requires two visible month grids");
    }
  }
  return {triggers,rows,errors:[...new Set(errors)],review:[...new Set(review)]};
}
