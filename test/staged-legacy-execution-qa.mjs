// One actual execution proof for the staged shared legacy gate, not activation.
// Fixed synthetic local form only. Never opens an account or writes a customer site.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {execFileSync,spawnSync} from "node:child_process";
import {createHash,randomBytes} from "node:crypto";
import assert from "node:assert/strict";
import {readSharedLease} from "../src/shared-browser-lease.mjs";
import {sameWindows,cleanupWitness} from "../src/daily-inventory.mjs";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),".."),state=path.join(os.homedir(),".webactueel-browserengine"),legacy=path.join(process.env.LOCALAPPDATA??"","BrowserControl"),active=path.join(legacy,"start-browser-task.ps1"),script=path.join(root,"src","legacy-router-shared.ps1"),runs=path.join(legacy,"general-r9-content-qa-20bfae954905","runs"),task=path.join(root,".runtime","legacy-fixture-gate-"+randomBytes(8).toString("hex")+".json");
const pin="79d3494154eaa519a82a921309b495743dc6770a8b8eec5cf12c17d34342b7ef";
const hash=()=>createHash("sha256").update(fs.readFileSync(active)).digest("hex");
const stop=()=>[path.join(state,"STOP"),path.join(legacy,"STOP")].some(f=>fs.existsSync(f));
const idle=ms=>new Promise(r=>setTimeout(r,ms));
function inventory(){
 const v=JSON.parse(execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command","[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); & '"+path.join(legacy,"get-chrome-windows.ps1").replace(/'/g,"''")+"'"],{encoding:"utf8",windowsHide:true,timeout:15000,maxBuffer:2000000}).trim());
 assert.equal(v.status,"INVENTORY");assert.equal(v.windowCount,1);assert.equal(v.windows.length,1);assert.equal(v.groupCount,0);return v;
}
function compare(a,b){
 const x=a.windows[0],y=b.windows[0],sameSet=(p,q)=>Array.isArray(p)&&Array.isArray(q)&&p.length===q.length&&[...p].sort().every((v,i)=>v===[...q].sort()[i]);
 return {...cleanupWitness(a,b),windowIdentityUnchanged:sameWindows(a,b),runtimeIdSetUnchanged:sameSet(x.tabRuntimeIds,y.tabRuntimeIds),selectedRuntimeIdUnchanged:x.selectedTabRuntimeId===y.selectedTabRuntimeId,titleHashSetUnchanged:sameSet(x.tabIdentityHashes,y.tabIdentityHashes)};
}
function ready(){
 assert(!stop()&&!readSharedLease(state)&&!["pending.json","daily-read.lock","shared-browser-recovery.lock","daily-pair.lock"].some(f=>fs.existsSync(path.join(state,f))),"TASK_OR_STOP_PRESENT");
 assert.equal(hash(),pin,"ACTIVE_LAUNCHER_CHANGED");
}
function run(plan){
 const x=plan?spawnSync("powershell.exe",["-NoProfile","-NonInteractive","-File",script,"-TaskFile",task,"-ScopeConfirmed","-IsolatedQa","-PlanOnly"],{encoding:"utf8",windowsHide:true,maxBuffer:2000000}):spawnSync(process.execPath,[path.join(root,"src","browser-task.mjs"),"--scope-confirmed","--legacy-fixture-task",task],{encoding:"utf8",windowsHide:true,maxBuffer:2000000});
 assert(!x.error,"LEGACY_PROCESS_FAILED");
 const marks=x.stdout.split(/\r?\n/).filter(l=>l.startsWith("ROUTER_EVIDENCE "));assert.equal(marks.length,1,"LEGACY_RECEIPT_REQUIRED");
 const file=path.resolve(marks[0].slice(16)),dir=path.dirname(file);
 assert(path.dirname(dir).toLowerCase()===runs.toLowerCase()&&/^[a-f0-9]{32}$/.test(path.basename(dir))&&path.basename(file)==="result.json"&&fs.lstatSync(file).isFile()&&!fs.lstatSync(file).isSymbolicLink(),"LEGACY_RECEIPT_SCOPE");
 const v=JSON.parse(fs.readFileSync(file,"utf8").replace(/^\uFEFF/,""));assert.equal(v.planOnly,plan);assert.equal(v.mayFallback,false);assert.equal(v.retryAllowed,false);assert.equal(v.authorityGranted,false);
 return {code:x.status,v};
}
function verifyFixture(r){
 let v=r;
 for(let i=0;i<10&&v.underlyingEvidence;i++){
  const f=path.resolve(v.underlyingEvidence),st=fs.lstatSync(f);
  assert(f.toLowerCase().startsWith(legacy.toLowerCase()+path.sep)&&f.endsWith(".json")&&st.isFile()&&!st.isSymbolicLink()&&st.size<=524288,"LEGACY_UNDERLYING_SCOPE");
  v=JSON.parse(fs.readFileSync(f,"utf8").replace(/^\uFEFF/,""));
  if(v.underlyingEvidence){assert.equal(v.status,"PASS");assert.equal(v.route,"playwright-local-form-qa")}
 }
 return v.status==="PASS_LOCAL_DAILY_ACTIONS"&&v.profileRemoved===true;
}
let created=false,result={status:"BLOCKED",dispatched:false};
try{
 assert(process.platform==="win32"&&process.argv.length===3&&process.argv[2]==="--scope-confirmed","EXPLICIT_QA_SCOPE_REQUIRED");
 ready();
 fs.writeFileSync(task,JSON.stringify({schema:1,intent:"local-form-qa",mode:"independent",effect:"local-test",provider:"playwright",existingProfile:false,descriptor:{suite:"synthetic-form"}}),{flag:"wx"});created=true;
 const p=run(true);assert(p.code===0&&p.v.status==="PLAN_READY"&&p.v.route==="playwright-local-form-qa"&&p.v.dispatchAttempted===false,"FIXTURE_PLAN_UNVERIFIED");
 const initial=inventory();await idle(750);const before=inventory();result.preflight=compare(initial,before);
 assert(result.preflight.existingTabsPreserved&&result.preflight.groupRemoved,"PHYSICAL_BASELINE_UNSTABLE");
 ready();result.dispatched=true;
 const r=run(false);result.legacyStatus=r.v.status;result.exitCode=r.code;result.legacyDispatch=r.v.dispatchAttempted;result.fixtureProfileRemoved=verifyFixture(r.v);
 const after=inventory();await idle(500);const final=inventory();result.physical=compare(before,after);result.finalStable=compare(after,final).existingTabsPreserved;
 result.leaseReleased=readSharedLease(state)===null;result.activeLauncherUnchanged=hash()===pin;result.entrypoint="browser-task.mjs --legacy-fixture-task";result.entryTemporaryFilesRemoved=!fs.readdirSync(path.join(root,".runtime")).some(x=>x.startsWith("legacy-entry-fixture-"));
 assert(r.code===0&&r.v.status==="PASS"&&r.v.route==="playwright-local-form-qa"&&r.v.dispatchAttempted===true&&result.fixtureProfileRemoved&&result.leaseReleased&&result.activeLauncherUnchanged&&result.entryTemporaryFilesRemoved,"LEGACY_FIXTURE_UNVERIFIED");
 assert(result.physical.existingTabsPreserved&&result.physical.groupRemoved&&result.finalStable,"PHYSICAL_BASELINE_CHANGED");
 result.status="PASS_STAGED_LEGACY_FIXTURE_EXECUTION";
}catch(e){result.status=result.dispatched?"NOT_ACCEPTED":"BLOCKED";result.reason=/^[A-Z0-9_:-]{1,100}$/.test(e.message)?e.message:"LEGACY_FIXTURE_QA_FAILED";process.exitCode=2}
finally{if(created&&fs.existsSync(task))fs.unlinkSync(task);result.temporaryTaskRemoved=!fs.existsSync(task);console.log(JSON.stringify(result))}
