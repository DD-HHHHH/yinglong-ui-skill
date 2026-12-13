"""Offline decoder for self-describing Figma canvas.fig (Kiwi).
Format references: https://github.com/evanw/kiwi and
https://github.com/sketch-hq/fig2sketch . No network calls.
Keep original .fig for lossless binary preservation. Zstandard payloads require the zstd CLI or Node with zlib.zstdDecompressSync.
"""
import base64, collections, gzip, hashlib, json, pathlib, struct, subprocess, sys, zipfile, zlib

class Reader:
    def __init__(self,b): self.b=b;self.i=0
    def u(self):
        b=self.b;i=self.i;v=b[i];i+=1
        if v<128:self.i=i;return v
        v&=127;s=7
        while True:
            x=b[i];i+=1;v|=(x&127)<<s
            if x<128:self.i=i;return v
            s+=7
            if s>70:raise ValueError("varint overflow")
    def u64(self):
        v=0
        for shift in range(0,57,7):
            b=self.byte()
            if b<128 or shift==56:return v|(b<<shift)
            v|=(b&127)<<shift
        raise ValueError("uint64 overflow")
    def s64(self):
        v=self.u64();return (v>>1)^-(v&1)
    def s(self):
        u=self.u();return (u>>1)^-(u&1)
    def byte(self):
        x=self.b[self.i];self.i+=1;return x
    def str(self):
        i=self.i;j=self.b.index(0,i);self.i=j+1;return self.b[i:j].decode("utf-8")
    def f(self):
        i=self.i;b=self.b
        if b[i]==0:self.i=i+1;return 0.0
        v=struct.unpack_from("<I",b,i)[0];self.i=i+4
        v=((v<<23)|(v>>9))&0xffffffff
        return struct.unpack("<f",struct.pack("<I",v))[0]
    def raw(self,n):
        i=self.i;self.i+=n
        if self.i>len(self.b):raise ValueError("truncated byte array")
        return self.b[i:self.i]
def schema(b):
    r=Reader(b);types=[]
    for _ in range(r.u()):
        name=r.str();kind=r.byte();fields=[]
        for _ in range(r.u()):fields.append((r.str(),r.s(),r.byte(),r.u()))
        types.append((name,kind,fields))
    if r.i!=len(b):raise ValueError("schema trailing bytes")
    return types
def decoder(r,types):
    funcs=[None]*len(types)
    primitive={-1:lambda:bool(r.byte()),-2:r.byte,-3:r.s,-4:r.u,-5:r.f,-6:r.str,-7:r.s64,-8:r.u64}
    def get(t):return primitive[t] if t<0 else lambda:funcs[t]()
    def arr(t):
        if t==-2:return lambda:{"$base64":base64.b64encode(r.raw(r.u())).decode("ascii")}
        f=get(t)
        return lambda:[f() for _ in range(r.u())]
    def message(fields):
        mapping={fid:(name,arr(t) if a else get(t)) for name,t,a,fid in fields}
        def decode():
            result={}
            while (fid:=r.u()):
                name,fn=mapping[fid];result[name]=fn()
            return result
        return decode
    def struct_(fields):
        fs=[(name,arr(t) if a else get(t)) for name,t,a,_ in fields]
        return lambda:{n:f() for n,f in fs}
    def enum(fields):
        values={fid:name for name,_,_,fid in fields}
        def decode_enum():
            v=r.u()
            return values[v] if v in values else {"$unknownEnum":v}
        return decode_enum
    for i,(name,kind,fields) in enumerate(types):
        funcs[i]=(enum,struct_,message)[kind](fields)
    return funcs, get, arr
def sha(b):return hashlib.sha256(b).hexdigest()
def dumps(x):return json.dumps(x,ensure_ascii=False,separators=(",",":"),allow_nan=True)
def guid(g):return str(g["sessionID"])+":"+str(g["localID"]) if isinstance(g,dict) and "sessionID" in g and "localID" in g else None
def inflate_payload(comp):
    if not comp.startswith(b"\x28\xb5\x2f\xfd"):
        return zlib.decompress(comp,-15)
    try:
        return subprocess.run(["zstd","-d","-c"],input=comp,capture_output=True,check=True).stdout
    except FileNotFoundError:
        # Node is already needed by the prototype engine. Never send design bytes to a service.
        script = "const z=require('node:zlib');if(!z.zstdDecompressSync)process.exit(42);process.stdout.write(z.zstdDecompressSync(require('node:fs').readFileSync(0)))"
        try:
            r=subprocess.run(["node","-e",script],input=comp,capture_output=True)
        except FileNotFoundError as exc:
            raise RuntimeError("zstd or a Node runtime with Zstandard support is required") from exc
        if r.returncode==42:
            raise RuntimeError("This Node runtime lacks Zstandard. Install zstd or use Node with Zstandard.")
        r.check_returncode()
        return r.stdout

def run(path,out):
    out.mkdir(parents=True,exist_ok=True)
    with zipfile.ZipFile(path) as z:
        raw=z.read("canvas.fig");meta=json.loads(z.read("meta.json"))
        images=[{"path":i.filename,"size":i.file_size,"crc32":i.CRC,"sha256":sha(z.read(i))} for i in z.infolist() if i.filename.startswith("images/") and not i.is_dir()]
    if raw[:8]!=b"fig-kiwi":raise ValueError("invalid magic")
    version,n=struct.unpack_from("<II",raw,8)
    sb=zlib.decompress(raw[16:16+n],-15)
    m=struct.unpack_from("<I",raw,16+n)[0];comp=raw[20+n:20+n+m]
    if len(raw)!=20+n+m:raise ValueError("unexpected archive length")
    data=inflate_payload(comp)
    types=schema(sb);r=Reader(data);funcs,get,arr=decoder(r,types)
    msg=next(t for t in types if t[0]=="Message")
    mapping={fid:(name,t,a) for name,t,a,fid in msg[2]}
    counts=collections.Counter();keys=collections.Counter();pages=[];parents={};ids=set();duplicates=0;root={};blobs=[];total=0
    with gzip.open(out/"nodes.jsonl.gz","wt",encoding="utf-8",compresslevel=3) as f, gzip.open(out/"blobs.jsonl.gz","wt",encoding="utf-8",compresslevel=3) as bf:
        while (fid:=r.u()):
            name,t,a=mapping[fid]
            if name=="nodeChanges":
                if not a:raise ValueError("expected node array")
                num=r.u();print("nodes",num,flush=True)
                for j in range(num):
                    x=funcs[t]();nid=guid(x.get("guid"));typ=x.get("type","UNKNOWN");typ=typ if isinstance(typ,str) else dumps(typ);counts[typ]+=1;keys.update(x.keys())
                    if nid:
                        if nid in ids:duplicates+=1
                        ids.add(nid);parents[nid]=guid((x.get("parentIndex") or {}).get("guid"))
                    if typ=="CANVAS":pages.append({"id":nid,"name":x.get("name"),"parent":parents.get(nid)})
                    f.write(dumps({"id":nid,"record":x})+"\n")
                    total+=1
                    if j%25000==0:print("decoded",j,"/",num,"offset",r.i,flush=True)
            elif name=="blobs":
                if not a:raise ValueError("expected blob array")
                num=r.u();print("blobs",num,flush=True)
                for j in range(num):
                    x=funcs[t]();bf.write(dumps({"index":j,"record":x})+"\n");blobs.append(j)
            else:
                root[name]=(arr(t) if a else get(t))()
    if r.i!=len(data):raise ValueError(f"message trailing bytes {len(data)-r.i}")
    summary={"sourceName":meta.get("file_name"),"file":str(path.name),"version":version,"schemaTypes":len(types),"decodedMessageBytes":len(data),"consumedBytes":r.i,"nodeRecords":total,"uniqueNodeIds":len(ids),"duplicateNodeIds":duplicates,"nodeTypes":dict(counts),"nodeFieldCounts":dict(keys),"pageCount":len(pages),"pages":pages,"blobCount":len(blobs),"embeddedImageCount":len(images),"missingParentIds":len({p for p in parents.values() if p and p not in ids}),"sourceCanvasSha256":sha(raw),"schemaSha256":sha(sb),"messageSha256":sha(data),"rootOtherFields":list(root),"rawNodePropertiesPreserved":True}
    for name,obj in [("summary.json",summary),("schema.json",types),("message-other.json",root),("images.json",images),("meta.json",meta)]:
        (out/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2,allow_nan=True),encoding="utf-8")
    print("DONE",json.dumps({k:v for k,v in summary.items() if k not in ("pages","nodeFieldCounts","nodeTypes")},ensure_ascii=False),flush=True)
if __name__=="__main__":run(pathlib.Path(sys.argv[1]),pathlib.Path(sys.argv[2]))
