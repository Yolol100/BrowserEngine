// Candidate entrypoint. Public reads default to Browse; no automatic fallback on uncertain effects.
// Only the fixed isolated legacy fixture may execute; other legacy routes remain plan-only.
import path from "node:path";import {fileURLToPath} from "node:url";import {spawnSync} from "node:child_process";
const args=process.argv.slice(2),base=path.dirname(fileURLToPath(import.meta.url));
const allowed=["--task","--fixture-task","--fixture-visible-task","--fixture-handoff-task","--fixture-preview-task","--fixture-live-task","--legacy-plan-only","--legacy-fixture-task"];
if(process.platform!=="win32"||args.length!==3||args[0]!=="--scope-confirmed"||!allowed.includes(args[1])||!path.isAbsolute(args[2])){
 console.log(JSON.stringify({status:"BLOCKED",reason:"EXPLICIT_SUPPORTED_TASK_REQUIRED",dispatched:false,mayFallback:false}));process.exitCode=2;
}else{
 const plan=args[1]==="--legacy-plan-only",fixture=args[1]==="--legacy-fixture-task",entry=path.join(base,plan?"legacy-router-gate.mjs":fixture?"legacy-fixture-gate.mjs":"daily-public-read.mjs");
 const child=spawnSync(process.execPath,[entry,...(plan?["--scope-confirmed","--plan-only","--task",args[2]]:fixture?["--scope-confirmed","--task",args[2]]:args)],{stdio:"inherit",windowsHide:true});
 process.exitCode=child.status??2;
}
