"""Build and verify a private, self-contained design sample from a trusted local prototype."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
from setup_skill import ROOT,prepare


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check_delivery(out,source):
    def read(name):
        return json.loads((out/(name+".json")).read_bytes())
    sample=out/"design.html"
    target=digest(sample)
    original=digest(source)
    run=read("source-journeys")
    replay=read("design-journeys")
    layouts=read("viewports")
    qa=read("design-qa")
    plan=read("sample-plan")
    if not all(item["pass"] for item in (run,replay,layouts,qa)):
        raise ValueError("incomplete browser checks")
    if not (original==run["sha256"]==read("manifest")["sha256"]==plan["sourceHash"]):
        raise ValueError("source changed")
    if not all(item["sha256"]==target for item in (replay,layouts,qa)):
        raise ValueError("output changed")
    if not run["steps"] or not run["screens"] or not qa["interactions"] or not plan["routes"]:
        raise ValueError("missing interaction evidence")
    if [(x['key'],x['route'],x['fingerprint']) for x in run["steps"]]!=[(x['key'],x['route'],x['fingerprint']) for x in replay["steps"]]:
        raise ValueError("inconsistent controls or business data")
    if run["downloads"]!=replay["downloads"] or run["popups"]!=replay["popups"]:
        raise ValueError("download or popup behavior changed")
    return dict(source=original,sha256=target,scenarios=len(run["scenarios"]),states=len(run["steps"]),
                layouts=len(layouts["screens"]),screens=len(replay["screens"]),routes=plan["routes"],
                approval=plan["approval"],pending=plan["reviewPending"],inactive=run["inactive"],
                remainingControlLabels=run["coverage"]["unvisited"],browserChecks=True,
                visualReview="Inspect design-journeys/ and viewports/ before handoff. No automatic production approval.")


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("prototype",type=Path)
    cli.add_argument("output",type=Path,help="new private directory")
    args=cli.parse_args()
    source=args.prototype.resolve(strict=True)
    out=args.output.resolve()
    if source.suffix.lower() not in (".html",".htm") or not source.is_file():
        cli.error("expected a trusted HTML file")
    if out.exists() and (not out.is_dir() or any(out.iterdir())):
        cli.error("choose a new output directory to preserve earlier work")
    out.mkdir(parents=True,exist_ok=True)
    env={**os.environ,"PYTHONUTF8":"1","YL_PYTHON":sys.executable,"YL_COMPLETE":"1"}
    for key in ["YL_CASES","YL_NO_SHOTS","YL_QUICK","YL_TRACE"]:env.pop(key,None)
    def run(*cmd):
        subprocess.run(cmd,check=True,env=env,cwd=ROOT)
    try:
        prepare(False)
        run("node","tools/prototype.mjs",source,out)
        if not json.loads((out/"scope.json").read_bytes())["supported"]:
            raise ValueError("New prototype structure. Use source-ast, retrieval and mapping to extend the journeys and adapter before handoff.")
        run(sys.executable,"tools/compose_sample.py",out)
        if not (out/"design.html").is_file():
            raise ValueError("No verified sample. Inspect page matches and read local source trees.")
        run("node","tools/arena-flows.mjs",out/"design.html",out,"design")
        run("node","tools/check-sample.mjs",out)
        run("node","tools/viewports.mjs",out)
        report=check_delivery(out,source)
    except Exception as e:
        (out/"delivery.json").write_text(json.dumps(dict(browserChecks=False,reason=str(e)),ensure_ascii=False),encoding="utf8")
        raise
    (out/"delivery.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf8")
    print("Verified sample for visual review:",out/"design.html")


if __name__=="__main__":
    main()

