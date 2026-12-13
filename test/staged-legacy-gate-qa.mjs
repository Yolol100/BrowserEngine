// Actual staged PowerShell entrypoint only in plan mode. No change to active launcher.
import fs from "node:fs";import os from "node:os";import path from "node:path";import {fileURLToPath} from "node:url";import {spawnSync} from "node:child_process";import {randomBytes} from "node:crypto";import assert from "node:assert/strict";
import {claimSharedLease,releaseSharedLease,readSharedLease} from "../src/shared-browser-lease.mjs";import {newSessionId} from "../src/controller.mjs";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),".."),state=path.join(os.homedir(),".webactueel-browserengine"),task=path.join(root,".runtime","staged-legacy-"+randomBytes(8).toString("hex")+".json"),script=path.join(root,"src","legacy-router-shared.ps1");
const verify=()=>{
 const x=spawnSync("powershell.exe",["-NoProfile","-NonInteractive","-File",script,"-TaskFile",task,"-ScopeConfirmed","-PlanOnly"],{encoding:"utf8",windowsHide:true,timeout:20000,maxBuffer:100000});
 assert(!x.error,"STAGED_WRAPPER_FAILED");const lines=x.stdout.trim().split(/\r?\n/),m=lines.filter(l=>l.startsWith("ROUTER_EVIDENCE "));assert.equal(m.length,1,"RECEIPT_MISSING");
 const v=JSON.parse(fs.readFileSync(m[0].slice(16),"utf8").replace(/^\uFEFF/,""));assert.equal(v.planOnly,true);assert.equal(v.dispatchAttempted,false);assert.equal(v.authorityGranted,false);assert.equal(v.mayFallback,false);return {code:x.status,status:v.status,reason:v.reason??null};
};
let owner,ownedFile=false,receipt={status:"FAIL"};
try{
 assert(process.platform==="win32"&&process.argv.length===3&&process.argv[2]==="--scope-confirmed","EXPLICIT_QA_SCOPE_REQUIRED");
 assert(!fs.existsSync(path.join(state,"pending.json"))&&!readSharedLease(state),"EXISTING_BROWSER_TASK");
 fs.writeFileSync(task,JSON.stringify({schema:1,intent:"normal-public-content",mode:"visible",effect:"read",provider:"native",existingProfile:true,descriptor:{start:{url:"https://www.iana.org/help/example-domains",title:"Example Domains",marker:"Example Domains"},scroll:false,maxItems:6}}),{flag:"wx"});ownedFile=true;
 owner=claimSharedLease(state,"browse",newSessionId());const refused=verify();assert.equal(refused.code,1);assert.equal(refused.reason,"SHARED_BROWSER_BUSY");assert.deepEqual(readSharedLease(state),owner);
 releaseSharedLease(state,owner);owner=undefined;
 const plan=verify();assert.equal(plan.code,0);assert.equal(plan.status,"PLAN_READY");assert.equal(readSharedLease(state),null);
 receipt={status:"PASS_STAGED_LEGACY_ENTRY",collisionRefused:true,actualLegacyPlan:true,dispatchAttempted:false,leaseReleased:true};
}catch(e){receipt.reason=/^[A-Z0-9_:-]{1,100}$/.test(e.message)?e.message:"STAGED_GATE_ASSERTION_FAILED";process.exitCode=2}
finally{if(owner)releaseSharedLease(state,owner);if(ownedFile)fs.unlinkSync(task);receipt.temporaryTaskRemoved=!fs.existsSync(task);console.log(JSON.stringify(receipt))}
