// One version of the two designs for the prototype matcher and offline inspector.
import fs from "node:fs";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";

import { createGunzip } from "node:zlib";

const json = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
export const hash = (b) => createHash("sha256").update(b).digest("hex");
let cached;
export function catalog() {
  if (cached) return cached;
  const meta=json("knowledge/catalog.json");
  const revision=json("knowledge/updates.json");
  const binary=fs.readFileSync(revision.path);
  if(hash(binary)!==revision.sha256 || revision.sha256!==meta.deltaSha256) throw Error("design revision mismatch");
  const delta=JSON.parse(gunzipSync(binary));
  const files = new Map([...meta.drafts,...meta.components].map((p)=>[p.file,p]));
  for (const [file,part] of Object.entries(delta)) {
    if(files.get(file)?.sha256 !== part.base) throw Error("wrong base for " + file);
    part.remove=new Set(part.remove);
    part.added=new Set(part.added);
  }
  cached={meta,revision,delta,files};
  return cached;
}
export function packed(name) {
  const {meta}=catalog();
  const binary=fs.readFileSync("knowledge/"+name+".json.gz");
  if(meta.packed?.[name] && hash(binary)!==meta.packed[name]) throw Error("reference index changed: "+name);
  return JSON.parse(gunzipSync(binary));
}

export function parseRecord(line) {
  try { return JSON.parse(line); }
  catch (error) {
    const safe=line.replace(/"(?:[^"\\]|\\.)*"|-?Infinity|NaN/g,(x)=>x.startsWith('"')?x:"null");
    if (safe===line) throw error;
    return JSON.parse(safe);
  }
}

function record(line,part,id) {
  if(part?.remove.has(id)) return null;
  const written=part?.write[id], children=part?.children[id];
  const raw=written||parseRecord(line);
  const r=children?{...raw,children}:raw;
  if(r.id!==id || id!==r.guid?.sessionID+":"+r.guid?.localID) throw Error("incorrect identity "+id);
  return {r, recordSha256:hash(written||children?JSON.stringify(r):line), revision:!!(written||children)};
}
export function* records(file,buffer=fs.readFileSync(file)) {
  const {files,delta}=catalog();
  if(hash(buffer)!==files.get(file)?.sha256) throw Error("partition changed: "+file);
  const part=delta[file];
  const ids=new Set();
  for(const line of gunzipSync(buffer).toString().trimEnd().split(/\r?\n/)){
    const id=/^\{"id":"([^"]+)"/.exec(line)?.[1] ?? parseRecord(line).id;
    if(ids.has(id)||part?.added.has(id)) throw Error("duplicate node "+id);
    ids.add(id);
    const entry=record(line,part,id);
    if(entry) yield entry;
  }
  for (const id of part?.added||[]) yield record(null,part,id);
  if(ids.size+(part?.added.size||0)-(part?.remove.size||0)!==files.get(file).rows) throw Error("partition count changed: "+file);
}

// Read only requested symbols. Verify the entire compressed partition before returning.
export async function selectIDs(file, ids) {
  const {files,delta}=catalog();
  const part=delta[file];
  const stream=fs.createReadStream(file);
  const sha=createHash("sha256");
  stream.on("data",(chunk)=>sha.update(chunk));
  const gunzip=createGunzip();
  stream.on("error",(e)=>gunzip.destroy(e));
  const result=[];
  // Kiwi text may contain literal U+2028/U+2029. JSONL boundaries are LF only.
  const input=stream.pipe(gunzip).setEncoding("utf8");
  let pending="";
  function accept(line){
    const id=/^\{"id":"([^"]+)"/.exec(line)?.[1] ?? parseRecord(line).id;
    if(!ids.has(id))return;
    const entry=record(line,part,id);
    if(entry)result.push(entry);
  }
  for await (const chunk of input) {
    const lines=(pending+chunk).split("\n");
    pending=lines.pop();
    for(const line of lines)accept(line.endsWith("\r")?line.slice(0,-1):line);
  }
  if(pending)accept(pending);
  if (sha.digest("hex")!==files.get(file)?.sha256) throw Error("partition changed: "+file);
  for (const id of part?.added||[]) if(ids.has(id))result.push(record(null,part,id));
  return result;
}
let links;
export function relations(){
  if(!links) {
    const data=packed("relations");
    const {files,revision}=catalog();
    if(data.deltaSha256!==revision.sha256 || data.origin!==revision.sources.components.current.originSha256 ||
       [...files].some(([file,p])=>data.layers[file]!==p.sha256)) throw Error("stale relationships");
    links=data;
  }
  return links;
}
export function styleReferences(namespace,r){
  const result={};
  for(const [key,value] of Object.entries(r)){
    if(!key.startsWith("styleId") || !value)continue;
    const ref=value.assetRef;
    if(ref) {
      const options=(relations().styles[namespace][hash(ref.key)]||[]).filter(([_,v])=>v&&v===ref.version);
      result[key]={version:ref.version,target:options.length===1?options[0][0]:null,basis:"key-version"};
    }else{
      const g=value.guid||value;
      if (g.sessionID!=null && g.localID!=null)result[key]={target:g.sessionID+":"+g.localID,basis:"guid"};
    }
  }
  return result;
}

