"""Prepare or verify an installed, complete Yinglong UI Skill without contacting Figma."""
import argparse
import json
import os
import shutil
import sqlite3
import subprocess
import sys
from contextlib import closing
from pathlib import Path
import knowledge as kb

ROOT=kb.ROOT

def run(args):
    return subprocess.run(args,cwd=ROOT,check=True,env={**os.environ,"PYTHONUTF8":"1"})

def prepare(install=False):
    if sys.version_info<(3,10):
        raise SystemExit("Use Python 3.10 or later")
    node=shutil.which("node")
    if not node or int(subprocess.check_output([node,"-p","process.versions.node.split('.')[0]"]))<22:
        raise SystemExit("Install Node.js 22+ and npm first")
    catalog=kb.read("knowledge/catalog.json")
    for ns,entry in (("drafts","0:1"),("components","750:23479")):
        if entry not in {p['page']for p in catalog[ns]}:
            raise ValueError("missing catalog entry "+entry)
        for item in catalog[ns]:
            if not (ROOT/item["file"]).is_file():
                raise FileNotFoundError(item["file"])
    if install:
        npm=shutil.which("npm.cmd" if os.name=="nt" else "npm")
        if not npm:raise SystemExit("npm missing")
        # Existing projects may have local dependency customizations. Never clean them here.
        if not (ROOT/"node_modules").exists():
            run([npm,"ci","--include=dev","--no-fund","--no-audit","--ignore-scripts"])
    smoke="""const {chromium}=require('@playwright/test');require('pngjs');
(async()=>{const b=await chromium.launch({channel:process.env.YL_BROWSER||'chrome'}).catch(()=>chromium.launch());
try{const p=await b.newPage({offline:true});await p.goto(require('url').pathToFileURL(require('path').resolve('knowledge/index.html')).href);
await p.locator('#board rect').first().waitFor({state:'attached',timeout:5000});
if(!await p.evaluate(()=>Array.from(document.images).every(i=>i.hidden||i.naturalWidth>0)))throw Error('missing demo asset');
console.log('Offline browser and sample OK')}finally{await b.close()}})().catch(e=>{console.error(e.message);process.exitCode=1})"""
    if install and subprocess.run([node,"-e",smoke],cwd=ROOT,capture_output=True).returncode:
        run([node,"node_modules/playwright/cli.js","install","chromium"])
    run([node,"-e",smoke])
    rev=kb.revision()[0]["sha256"]
    ready=False
    if kb.DEFAULT.is_file():
        with closing(sqlite3.connect(kb.DEFAULT.resolve().as_uri()+"?mode=ro",uri=True)) as c:
            try:
                ready=(c.execute("pragma user_version").fetchone()[0]==2 and
                       c.execute("select sha from identity").fetchone()[0]==rev)
            except sqlite3.Error:pass
    if not ready:
        if not install:raise SystemExit("Index missing or stale. Run python tools/setup_skill.py --prepare")
        kb.build(kb.DEFAULT)
    with closing(sqlite3.connect(kb.DEFAULT.resolve().as_uri()+"?mode=ro",uri=True)) as c:
        c.row_factory=sqlite3.Row
        counts={ns:c.execute("select count(*) from resource where ns=?",(ns,)).fetchone()[0]for ns in kb.SOURCES}
        if counts!={ns:sum(p["rows"] for p in catalog[ns])for ns in kb.SOURCES}:raise ValueError("index coverage")
        frames=kb.search(c,"drafts",title="数据挖掘",parent="108730:195846",kind="FRAME",limit=-1)
        board=kb.detail(c,"drafts","108840:373693",True)
        button=kb.detail(c,"components","22709:33461",True)
        if len(frames)<2 or not board["instances"] or button["variantParent"]!="22709:32356":
            raise ValueError("invalid local design retrieval")
        print(json.dumps(dict(index=counts,boards=len(frames),instances=len(board["instances"]),revision=rev)))

if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--prepare",action="store_true",help="install missing dependencies and build the local cache")
    prepare(cli.parse_args().prepare)

