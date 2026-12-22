import {test} from "node:test";
import assert from "node:assert/strict";
import {kind,search,plan} from "../core/prototype.mjs";
import {library} from "../core/library.mjs";
import {selectionSpec,matchesSelection} from "../core/selection.mjs";
test("Semantic controls precede tag and text heuristics",()=>{
 for (const [tag,role,attr,want] of [
  ["div","combobox",{},"Select"],["div","listbox",{},"Select"],["button","option",{},"Select"],
  ["button",null,{"aria-haspopup":"listbox"},"Select"],["button",null,{"aria-haspopup":"menu"},"Dropdown"],
  ["div","combobox",{"aria-haspopup":"tree"},"Cascader"],["input",null,{type:"radio"},"Radio"],
  ["input",null,{type:"checkbox"},"Checkbox"],["button","radio",{},"Radio"],["button",null,{},"Button"],
  ["input",null,{type:"date"},"DatePicker"],["input",null,{type:"search"},"Search"]])
    assert.equal(kind({tag,role,attr,label:"搜索条件"}),want);
});
test("Use Select parent and variant flags from the bundled Figma library",()=>{
 const t=search("Select").find(t=>t.title.startsWith("Select "));
 const lib=library(t);
 const ids=s=>lib.symbols.filter(v=>matchesSelection({...v,family:lib.rows.get(v.parent).name},s)).map(v=>v.id);
 const one=ids(selectionSpec({tag:"select",attr:{}}));
 assert.ok(one.includes("30477:106258")&&!one.includes("30661:107725"));
 const multi=ids(selectionSpec({tag:"button",role:"combobox",attr:{"aria-expanded":"true","data-multiple":"true"}}));
 assert.ok(multi.includes("30829:112857")&&!multi.includes("30661:107725")&&!multi.includes("30829:112821"));
 const rows=ids(selectionSpec({tag:"button",role:"option",parent:0},[{role:"listbox",attr:{"aria-multiselectable":"true"}}]));
 assert.ok(rows.includes("30818:109001")&&!rows.includes("30818:108972"));
 assert.equal(selectionSpec({role:"combobox",attr:{}}).multiple,null);
 const menu=ids({part:"list",multiple:false});assert.ok(menu.includes("30829:109484")&&!menu.includes("30829:109854"));
});
test("Planner retains cardinality and limits candidate families",()=>{
 const a={nodes:[{id:0,parent:null,children:[],tag:"div",role:"combobox",attr:{"data-multiple":"true","aria-expanded":"false"},w:280,h:32,style:{},label:"相关标签",visible:true,action:true}]};
 const [m]=plan(a,{trees:new Map()}).mappings;
 assert.equal(m.props.selection.multiple,true);
 assert.ok(m.candidates[0].options.length);
 assert.ok(m.candidates[0].options.every(v=>v.name.includes("多选=true")&&v.name.includes("展开=false")));
});
