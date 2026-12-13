"""Public geometry sample, excluding text values, source images and personal data."""
from knowledge import *

def generate():
    graph={r["id"]:r for r,h in stream("yinglong/Drafts/layers/108730-195846.jsonl.gz")}
    boards={}
    for i in graph["108730:195846"]["children"]:
        board=graph[i]
        if board.get("name") not in ("数据挖掘","任务概览"):continue
        blocks=[]
        def collect(key,base):
            n=graph[key]
            if not n.get("visible",True) or n.get("isSoftDeleted") or n.get("opacity")==0:return
            a,b,c,d,e,f=base
            t=n.get("transform",{})
            m,l,u,v,x,y=[t.get("m"+k,1 if k in ("00","11") else 0) for k in ("00","10","01","11","02","12")]
            matrix=[a*m+c*l,b*m+d*l,a*u+c*v,b*u+d*v,a*x+c*y+e,b*x+d*y+f]
            size=n.get("size")
            if size and size["x"] and size["y"]:
                blocks.append([key,n["type"],*[round(z,3) for z in matrix],round(size["x"],2),round(size["y"],2)])
            for sub in n.get("children",[]):collect(sub,matrix)
        for child in board["children"]:collect(child,[1,0,0,1,0,0])
        boards[i]=[board["size"]["x"],board["size"]["y"],blocks]
    return boards

if __name__=="__main__":
    data=generate()
    (ROOT/"knowledge/geometry.js").write_text("const geometry="+js(data)+";\n",encoding="utf8")
    print({k:len(v[-1]) for k,v in data.items()})

