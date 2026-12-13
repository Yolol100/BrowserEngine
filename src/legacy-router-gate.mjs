// Candidate legacy entry, plan-only until the active router is explicitly migrated.
// Uses the same durable lease as the actual daily Browse CLI. Does not grant task authority.
import fs from "node:fs";import path from "node:path";import os from "node:os";import {spawnSync} from "node:child_process";import {createHash} from "node:crypto";
import {newSessionId} from "./controller.mjs";import {claimSharedLease,releaseSharedLease} from "./shared-browser-lease.mjs";
const check=(v,c)=>{if(!v)throw Error(c)},args=process.argv.slice(2),root=path.join(os.homedir(),".webactueel-browserengine"),legacy=path.join(process.env.LOCALAPPDATA??"","BrowserControl");
let owner,result={status:"BLOCKED",dispatched:false};
try{
 check(process.platform==="win32"&&args.length===4&&args[0]==="--scope-confirmed"&&args[1]==="--plan-only"&&args[2]==="--task"&&path.isAbsolute(args[3]),"LEGACY_PLAN_ONLY_REQUIRED");
 const st=fs.lstatSync(args[3]);check(st.isFile()&&!st.isSymbolicLink()&&st.size>1&&st.size<=24000,"TASK_FILE_INVALID");
 check(!fs.existsSync(path.join(root,"STOP"))&&!fs.existsSync(path.join(legacy,"STOP")),"STOP_ACTIVE");
 check(!fs.existsSync(path.join(root,"shared-browser-recovery.lock")),"SHARED_RECOVERY_BUSY");
 owner=claimSharedLease(root,"legacy",newSessionId());
 check(!fs.existsSync(path.join(root,"pending.json"))&&!fs.existsSync(path.join(root,"daily-read.lock"))&&!fs.existsSync(path.join(root,"daily-pair.lock")),"BROWSE_TASK_OR_RECOVERY_PRESENT");
 const launcher=path.join(legacy,"start-browser-task.ps1");
 check(fs.lstatSync(launcher).isFile()&&!fs.lstatSync(launcher).isSymbolicLink()&&createHash("sha256").update(fs.readFileSync(launcher)).digest("hex")==="79d3494154eaa519a82a921309b495743dc6770a8b8eec5cf12c17d34342b7ef","LEGACY_LAUNCHER_CHANGED");
 // Only the existing pinned launcher's non-dispatching plan mode is admitted.
 const x=spawnSync("powershell.exe",["-NoProfile","-NonInteractive","-File",launcher,"-TaskFile",args[3],"-ScopeConfirmed","-PlanOnly"],{windowsHide:true,encoding:"utf8",timeout:20000,maxBuffer:1000000});
 check(!x.error&&x.status===0,"LEGACY_PLAN_NOT_VERIFIED");
 const m=x.stdout.split(/\r?\n/).filter(l=>l.startsWith("ROUTER_EVIDENCE "));
 check(m.length===1,"LEGACY_PLAN_RECEIPT_REQUIRED");
 const evidence=path.resolve(m[0].slice("ROUTER_EVIDENCE ".length).trim());
 const runs=path.join(legacy,"general-r9-content-qa-20bfae954905","runs"),dir=path.dirname(evidence);
 check(path.dirname(dir).toLowerCase()===runs.toLowerCase()&&/^[a-f0-9]{32}$/.test(path.basename(dir))&&path.basename(evidence)==="result.json"&&fs.lstatSync(evidence).isFile()&&!fs.lstatSync(evidence).isSymbolicLink(),"LEGACY_RECEIPT_SCOPE");
 const v=JSON.parse(fs.readFileSync(evidence,"utf8").replace(/^\uFEFF/,""));
 check(v.status==="PLAN_READY"&&v.planOnly===true&&v.dispatchAttempted===false&&v.authorityGranted===false&&v.retryAllowed===false&&v.mayFallback===false,"LEGACY_PLAN_UNVERIFIED");
 result={status:"PASS_LEGACY_GATED_PLAN",dispatched:false,planOnly:true,legacyRoute:v.route,receiptVerified:true};
 // Existing legacy receipt belongs to the old router, not this wrapper; preserve its audit record.
}catch(e){result.reason=/^[A-Z0-9_:-]{1,100}$/.test(String(e.message))?e.message:"LEGACY_GATE_FAILED";process.exitCode=2}
finally{if(owner){try{releaseSharedLease(root,owner);result.sharedLeaseReleased=true}catch{result.sharedLeaseReleased=false;process.exitCode=2}}console.log(JSON.stringify(result))}
