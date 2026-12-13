import {catalog,selectIDs,relations,styleReferences} from "./current-layers.mjs";
// Stream exact IDs only. A Drafts symbol ID cannot identify a component in
// another Figma document unless a stable key or a reviewed mapping links it.
export async function masters(tree) {
  const wanted = new Map();
  for (const n of tree) {
    const g = n.symbolData?.symbolID;
    if (n.type !== "INSTANCE" || !g) continue;
    const id = g.sessionID + ":" + g.localID;
    if (!wanted.has(id))
      wanted.set(id, {
        id,
        namespace: "drafts",
        instances: [],
        status: "missing",
      });
    wanted.get(id).instances.push(n.id);
  }
  const {meta}=catalog();
  const data=relations();
  const remaining=new Set(wanted.keys());
  // Internal symbols are concentrated on the internal-only canvas.
  const pages=[...meta.drafts].sort((a,b)=>(b.types.COMPONENT||0)-(a.types.COMPONENT||0));
  for(const p of pages){
    if(!remaining.size)break;
    if(!p.types.COMPONENT)continue;
    const source=p.file;
    for (const {r:record,recordSha256} of await selectIDs(source,remaining)) {
      const id=record.id,match=wanted.get(id);
      const ref=data.masters[id];
      const publication=ref?Object.fromEntries(data.masterColumns.map((key,n)=>[key,ref[n]])):null;
      Object.assign(match, {
        source,page:p.page,publication,
        status:record.type==="SYMBOL"?"local-symbol":"reference-only",
        name:record.name,type:record.type,
        hash:recordSha256,
        properties:record.componentPropDefs,
        variantValues:record.variantPropSpecs,
        version:record.sharedSymbolVersion,
        interactions:record.prototypeInteractions,
        styles:styleReferences("drafts",record),
        children:record.children,
      });
      remaining.delete(id);
    }
  }
  return [...wanted.values()];
}
