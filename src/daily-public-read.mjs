// Explicitly approved daily Chrome candidate: public reads or local synthetic interaction QA only.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import net from "node:net";
import {fileURLToPath} from "node:url";
import {spawn,execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {BROWSE_PIN,BROWSE_VERSION,newSessionId,runTask,parsePublicTask} from "./controller.mjs";
import {connectBrowse} from "./mcp-stdio.mjs";
import {verifyLocalRelay} from "./relay-identity.mjs";
import {groupList,taskGroupWitness,cleanupWitness} from "./daily-inventory.mjs";
import {parseFixturePlan} from "./interaction-plan.mjs";
import {createPauseGate} from "./pause-gate.mjs";
import {openFixture} from "./fixture-page.mjs";
import {claimSharedLease,releaseSharedLease,readSharedLease} from "./shared-browser-lease.mjs";
import {replaceOwnedRecord} from "./owned-record.mjs";
import {makePresenceFrame} from "./presence-frame.mjs";
const check=(v,c)=>{if(!v)throw Error(c)};
const args=process.argv.slice(2);
let task;
const publicRead=args[1]==="--task";const fixtureHandoff=args[1]==="--fixture-handoff-task";const fixturePreview=args[1]==="--fixture-preview-task";const fixtureLive=args[1]==="--fixture-live-task";const fixtureKeepVisible=args[1]==="--fixture-visible-task"||fixtureHandoff||fixturePreview||fixtureLive;
try{
 check(process.platform==="win32"&&args.length===3&&args[0]==="--scope-confirmed"&&["--task","--fixture-task","--fixture-visible-task","--fixture-handoff-task","--fixture-preview-task","--fixture-live-task"].includes(args[1])&&path.isAbsolute(args[2]),"EXPLICIT_DAILY_PUBLIC_SCOPE_REQUIRED");
 const st=fs.lstatSync(args[2]);check(st.isFile()&&!st.isSymbolicLink()&&st.size>1&&st.size<=8192,"INVALID_PUBLIC_TASK_FILE");
 const input=JSON.parse(fs.readFileSync(args[2],"utf8"));
 task=publicRead?parsePublicTask(input):parseFixturePlan(input,{allowHandoff:fixtureHandoff});
}catch(e){console.log(JSON.stringify({status:"BLOCKED",phase:"preflight",dispatched:false,reason:/^[A-Z0-9_:-]{1,100}$/.test(String(e.message))?e.message:"INVALID_TASK_INPUT"}));process.exit(2)}
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),".."),base=path.join(os.homedir(),".webactueel-browserengine"),legacy=path.join(process.env.LOCALAPPDATA,"BrowserControl");
const pending=path.join(base,"pending.json"),config=path.join(base,"daily-connection.json"),home=path.join(base,"daily-relay"),lock=path.join(base,"daily-read.lock");
const terminal=new Set(["completed","completed_with_error","interrupted","cleanup_blocked","failed_preserved","stopped_preserved"]);
function legacyRecords(){const j=JSON.parse(fs.readFileSync(path.join(legacy,"task-sessions.json"),"utf8"));const r=Array.isArray(j.sessions)?j.sessions:Object.values(j.sessions);check(r.every(x=>terminal.has(x.state)),"LEGACY_TASK_ACTIVE_OR_UNKNOWN");return r}
const stop=()=>{try{legacyRecords();return fs.existsSync(path.join(base,"STOP"))||fs.existsSync(path.join(legacy,"STOP"))||(shared!==undefined&&JSON.stringify(readSharedLease(base))!==JSON.stringify(shared))}catch{return true}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),id=newSessionId();
let relay,client,fixture,live,shared,claimed=false,pendingClaimed=false,phase="preflight",result={status:"BLOCKED"},lastRecord,baseline,physical,content,fixtureDiagnostic;
function inv(){
 const p=path.join(legacy,"get-chrome-windows.ps1");
 const raw=execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command","[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); & '"+p.replace(/'/g,"''")+"'"],{encoding:"utf8",windowsHide:true,timeout:15000,maxBuffer:2000000});
 const v=JSON.parse(raw.trim());check(v.status==="INVENTORY"&&v.windowCount===1&&Array.isArray(v.windows)&&v.windows.length===1,"ONE_CHROME_WINDOW_REQUIRED");return v;
}
function writeRecord(v){
 replaceOwnedRecord(pending,v,id);
 lastRecord=v;
 if(!physical&&v.checks?.includes("navigate")){try{physical=taskGroupWitness(baseline,inv(),id)}catch{physical={created:false,background:false,otherGroupsPreserved:false,tabCountConsistent:false}}}
}
async function end(c){if(!c)return true;if(c.exitCode===null&&c.signalCode===null){c.kill();await Promise.race([new Promise(r=>c.once("close",r)),sleep(3000)])}return c.exitCode!==null||c.signalCode!==null}
async function free(p){const s=net.createServer();await new Promise((r,j)=>s.once("error",()=>j(Error("BROWSE_PORT_OCCUPIED"))).listen(p,"127.0.0.1",r));await new Promise(r=>s.close(r))}
try{
 check(!stop()&&!fs.existsSync(pending)&&!fs.existsSync(lock)&&!fs.existsSync(path.join(base,"daily-pair.lock"))&&!fs.existsSync(path.join(root,".runtime","isolated-run.lock")),"EXISTING_TASK_OR_STOP");
 for(const f of [base,home])check(fs.lstatSync(f).isDirectory()&&!fs.lstatSync(f).isSymbolicLink(),"PRIVATE_STATE_REQUIRED");
 check(fs.lstatSync(config).isFile()&&!fs.lstatSync(config).isSymbolicLink()&&fs.statSync(config).size<8192,"DAILY_CONFIG_REQUIRED");
 const c=JSON.parse(fs.readFileSync(config,"utf8")),exe=path.join(root,".runtime","verified-windows","windows-x64","browse.exe"),port=19997;
 check(Object.keys(c).sort().join(",")==="browseExecutable,browserId,buildId,relayPort,runtimeHome,sha256"&&path.resolve(c.browseExecutable)===path.resolve(exe)&&path.resolve(c.runtimeHome)===path.resolve(home)&&fs.realpathSync(c.runtimeHome)===fs.realpathSync(home)&&c.relayPort===port&&c.buildId===BROWSE_PIN.buildId&&c.sha256===BROWSE_PIN.windowsArtifact.exeSha256&&/^[A-Za-z0-9._-]{1,128}$/.test(c.browserId),"DAILY_CONFIG_CHANGED");
 check(createHash("sha256").update(fs.readFileSync(exe)).digest("hex")===c.sha256,"BINARY_CHANGED");
 check(!fs.existsSync(path.join(base,"shared-browser-recovery.lock")),"SHARED_RECOVERY_BUSY");
 shared=claimSharedLease(base,"browse",id);
 check(!stop()&&!fs.existsSync(pending)&&!fs.existsSync(lock)&&!fs.existsSync(path.join(base,"daily-pair.lock"))&&!fs.existsSync(path.join(base,"shared-browser-recovery.lock")),"EXISTING_TASK_OR_STOP");
 const recs=legacyRecords();baseline=inv();
 const preserved=recs.filter(r=>["failed_preserved","cleanup_blocked","stopped_preserved","interrupted"].includes(r.state)&&typeof r.groupName==="string"&&r.groupName);
 check(!groupList(baseline).some(g=>preserved.some(r=>r.groupName===g.title)),"LEGACY_GROUP_PRESENT");
 fs.writeFileSync(lock,JSON.stringify({sessionId:id,pid:process.pid}),{flag:"wx",mode:0o600});claimed=true;
 fs.writeFileSync(pending,JSON.stringify({sessionId:id,phase:"preflight",dispatched:false}),{flag:"wx",mode:0o600});pendingClaimed=true;
 for(const p of [19988,19990,19991,19992,19993,19994,19995,19996,19997])await free(p);
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>["PATH","PATHEXT","SYSTEMROOT","WINDIR","COMSPEC","HOME","USERPROFILE","LOCALAPPDATA","APPDATA","TEMP","TMP","PROGRAMFILES","PROGRAMFILES(X86)","PROGRAMDATA"].includes(k.toUpperCase())));
 Object.assign(env,{OPENCODE_BROWSER_HOME:home,OPENCODE_BROWSER_PORT:String(port),OPENCODE_BROWSER_AUTOSTART:"0",OPENCODE_BROWSER_AUTO_UPDATE:"off",OPENCODE_BROWSER_TOOLS:"plain"});
 phase="relay";relay=spawn(exe,["serve"],{env,windowsHide:true,stdio:["ignore","pipe","pipe"]});relay.on("error",()=>{});relay.stdout.resume();relay.stderr.resume();
 let v;for(let i=0;i<60;i++){check(!stop(),"STOP_ACTIVE");try{const r=await fetch("http://127.0.0.1:"+port+"/version",{signal:AbortSignal.timeout(300),redirect:"error"});if(r.ok){v=await r.json();break}}catch{}await sleep(100)}
 check(v?.version===BROWSE_VERSION&&v.buildId===BROWSE_PIN.buildId&&v.pid===relay.pid,"RELAY_IDENTITY_REQUIRED");verifyLocalRelay(home,port,v);
 const bindings=execFileSync("netstat.exe",["-ano","-p","TCP"],{encoding:"utf8",windowsHide:true}).split(/\r?\n/).map(x=>x.trim().split(/\s+/)).filter(x=>x[0]==="TCP"&&x[1]?.endsWith(":"+port)&&x[3]==="LISTENING"&&x[4]===String(relay.pid));check(bindings.length===1&&bindings[0][1]==="127.0.0.1:"+port,"LOOPBACK_ONLY_REQUIRED");
 client=await connectBrowse(exe,{env,stop,requestTimeout:publicRead?10000:fixtureHandoff?80000:30000,allowHandoff:fixtureHandoff,allowFixturePreview:fixturePreview||fixtureLive,...(publicRead?{}:{fixtureDiagnostic:d=>{fixtureDiagnostic=d}})});
 phase="reconnect";let ready;for(let i=0;i<50;i++){check(!stop(),"STOP_ACTIVE");const r=await client.call("status");if(r.connected&&r.extension?.connected&&r.extension.protocolCompatible&&r.extension.browsers?.length===1){ready=r;break}await sleep(400)}
 check(ready?.extension.browsers[0].id===c.browserId&&ready.tabs.length===0&&ready.relay?.instanceId===v.instanceId,"DAILY_RECONNECT_NOT_VERIFIED");
 phase=publicRead?"public_read":"fixture_interactive";
 if(!publicRead)fixture=await openFixture(id);
 if(fixtureLive){check(task.actions[0]?.action==="move"||task.actions[0]?.action==="snapshot"&&task.actions[1]?.action==="move","LIVE_PREVIEW_REQUIRES_POINTER");const {openLivePresenceWitness}=await import("../test/verify-live-presence.mjs");live=await openLivePresenceWitness();}
 const r=await runTask({call:client.call,spec:{url:publicRead?task.url:fixture.url,title:publicRead?task.title:fixture.title,browserId:c.browserId,sessionId:id,buildId:c.buildId,relayPort:port,relayInstance:v.instanceId,relayPid:v.pid,...(publicRead?{request:task} :{plan:task,fixtureKeepVisible,allowHandoff:fixtureHandoff})},stop,record:writeRecord,...(publicRead?{}:{pauseGate:createPauseGate(base,id,{stop})}),...(fixturePreview?{preview:async p=>{const {verifyPresenceFrame}=await import("../test/verify-presence-frame.mjs");return verifyPresenceFrame(makePresenceFrame(p))}}:{}),...(fixtureLive?{livePreview:p=>live.publish(p)}:{})});
 const contentLength=typeof r.content==="string"?r.content.length:0,markerVerified=publicRead&&typeof r.content==="string"&&r.content.includes(task.marker);
 const planVerified=!publicRead&&r.status==="PASS_RELAY_FIXTURE"&&JSON.stringify(r.checks)===JSON.stringify(["navigate",...task.actions.map(a=>a.action)])&&(!task.actions.some(a=>a.action==="scroll")||r.wheelWitness===true);
 // End the independent preview renderer before taking the physical Chrome witness.
 if(live){check(await live.close(),"LIVE_VIEWER_CLEANUP_UNVERIFIED");}
 const endState=cleanupWitness(baseline,inv());
 const accepted=(publicRead?r.status==="PASS_PUBLIC_READ"&&markerVerified:planVerified)&&endState.existingTabsPreserved&&endState.groupRemoved&&physical?.created&&physical.background&&physical.otherGroupsPreserved&&physical.tabCountConsistent;
 result={status:accepted?(publicRead?"PASS_DAILY_CHROME_PUBLIC_READ":"PASS_DAILY_CHROME_FIXTURE"):"DAILY_ACCEPTANCE_NOT_COMPLETE",controllerStatus:r.status,reason:r.reason??null,phase:r.phase??phase,dispatched:r.dispatched,checks:r.checks,...(publicRead?{contentLength,markerVerified}:{planVerified,wheelWitness:r.wheelWitness===true,pauseCount:r.pauseCount??0,handoffCount:r.handoffCount??0,fixtureHandoff,fixtureKeepVisible,inputDiagnostic:r.inputDiagnostic??null,pauseDiagnostic:r.pauseDiagnostic??null,scrollSettled:r.scrollSettled??0,presencePreview:r.presencePreview??null,livePresence:r.livePresence??null,previewReadRetries:r.previewReadRetries??0,fieldWheelResettles:r.fieldWheelResettles??0,inputSettled:r.inputSettled??0,previewDiagnostic:r.previewDiagnostic??null}),physical,...endState,relayTabAbsent:r.cleanup==="RELAY_TAB_ABSENT",reconnectedWithoutPairing:true};
 if(accepted&&publicRead)content=r.content;else if(!accepted)process.exitCode=2;
}catch(e){result={status:"BLOCKED_OR_PRESERVED",phase,reason:/^[A-Z0-9_:-]{1,100}$/.test(String(e.message))?e.message:"DAILY_READ_OR_WITNESS_FAILED",dispatched:lastRecord?.dispatched===true};process.exitCode=2}
finally{
 if(client)try{result.mcpClosed=await client.close()}catch{result.mcpClosed=false}
 result.relayClosed=await end(relay);
 try{result.livePresenceClosed=!live||await live.close()}catch{result.livePresenceClosed=false}
 try{result.fixtureClosed=!fixture||await fixture.close()}catch{result.fixtureClosed=false}
 const passed=["PASS_DAILY_CHROME_PUBLIC_READ","PASS_DAILY_CHROME_FIXTURE"].includes(result.status);
 const safe=result.mcpClosed!==false&&result.relayClosed&&result.fixtureClosed&&result.livePresenceClosed&&(passed||lastRecord?.dispatched!==true);
 if(pendingClaimed&&safe){try{check(JSON.parse(fs.readFileSync(pending,"utf8")).sessionId===id,"PENDING_CHANGED");fs.unlinkSync(pending);result.pendingCleared=true}catch{result.pendingCleared=false;process.exitCode=2}}
 if(claimed&&safe&&result.pendingCleared!==false){try{check(JSON.parse(fs.readFileSync(lock,"utf8")).sessionId===id,"LOCK_CHANGED");fs.unlinkSync(lock);result.lockCleared=true}catch{result.lockCleared=false;process.exitCode=2}}
 if(shared&&safe&&result.pendingCleared!==false&&result.lockCleared!==false){try{releaseSharedLease(base,shared);result.sharedLeaseReleased=true}catch{result.sharedLeaseReleased=false;process.exitCode=2}}
 if(passed&&result.mcpClosed===true&&result.relayClosed&&result.fixtureClosed&&result.livePresenceClosed&&result.pendingCleared&&result.lockCleared&&result.sharedLeaseReleased){if(publicRead)result.content=content}
 else if(passed){result.status="DAILY_FINALIZATION_UNVERIFIED";process.exitCode=2}
 if(fixtureDiagnostic)result.fixtureDiagnostic=fixtureDiagnostic;
 console.log(JSON.stringify(result));
}
