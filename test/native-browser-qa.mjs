import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import {spawn} from "node:child_process";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {BROWSE_PIN,BROWSE_VERSION,newSessionId,parsePublicTask} from "../src/controller.mjs";
import {connectBrowse} from "../src/mcp-stdio.mjs";
// Shared disposable-browser lifecycle: regression QA or one explicit public task.
// No normal-profile connection, persistent pairing, or background service.
const args=process.argv.slice(2);
const taskOnly=args.length===4&&args[2]==="--task";
const publicExample=args[2]==="--public-read-example";
let publicTask;
try{
 if(args[0]!=="--scope-confirmed"||typeof args[1]!=="string"||!path.isAbsolute(args[1])||!(args.length===2||args.length===3&&publicExample||taskOnly))throw Error("EXPLICIT_QA_SCOPE_REQUIRED");
 if(taskOnly){
  const f=args[3];
  if(!path.isAbsolute(f))throw Error("INVALID_PUBLIC_TASK_FILE");
  const st=fs.lstatSync(f);
  if(!st.isFile()||st.isSymbolicLink()||st.size<2||st.size>8192)throw Error("INVALID_PUBLIC_TASK_FILE");
  publicTask=parsePublicTask(JSON.parse(fs.readFileSync(f,"utf8")));
 }
}catch(e){
 const reason=String(e?.message??"");
 fs.writeSync(1,JSON.stringify({status:"BLOCKED",phase:"preflight",dispatched:false,reason:/^[A-Z0-9_:-]{1,100}$/.test(reason)?reason:"INVALID_TASK_INPUT"})+"\n");
 process.exit(2);
}

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../.runtime");
const exe=path.join(root,"verified-windows","windows-x64","browse.exe"),ext=path.join(root,"extension");
let state,profile,home;
const stopFile=process.env.LOCALAPPDATA?path.join(process.env.LOCALAPPDATA,"BrowserControl","STOP"):null;
const privateRoot=path.join(os.homedir(),".webactueel-browserengine");
const stop=()=>!!stopFile&&fs.existsSync(stopFile)||fs.existsSync(path.join(privateRoot,"STOP"));
const port=19997,id=newSessionId(),runLock=path.join(root,"isolated-run.lock");
let claimed=false,resultText,cliForced=false;
let relay,pair,client,context,worker,relayExit,pairExit,cli,cliExit,receipt={status:"FAIL",scope:"disposable Chromium profile, native Browse only",mode:taskOnly?"public-task":"regression"},phase="preflight";
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function launch(args,env){const c=spawn(exe,args,{env,shell:false,windowsHide:true,stdio:["ignore","pipe","pipe"]});c.on("error",()=>{});c.stderr.resume();const exit=new Promise(r=>c.once("close",code=>r(code)));return {c,exit};}
async function end(c,exit){if(!c)return true;if(c.exitCode===null&&c.signalCode===null){c.kill();await Promise.race([exit,sleep(3000)]);}return c.exitCode!==null||c.signalCode!==null;}
async function free(p){const s=net.createServer();await new Promise((resolve,reject)=>s.once("error",()=>reject(Error("BROWSE_PORT_ALREADY_IN_USE"))).listen(p,"127.0.0.1",resolve));await new Promise(r=>s.close(r));}
try{
 assert(!stop(),"STOP_ACTIVE");
 assert(!fs.existsSync(path.join(privateRoot,"pending.json")),"EXISTING_PENDING_TASK");
 assert(!fs.existsSync(runLock),"EXISTING_ISOLATED_RUN");
 fs.writeFileSync(runLock,JSON.stringify({id,pid:process.pid}),{flag:"wx",mode:0o600});claimed=true;
 state=fs.mkdtempSync(path.join(root,"qa-state-"));profile=path.join(state,"chromium-profile");home=path.join(state,"qa-state-relay");
 assert.equal(createHash("sha256").update(fs.readFileSync(exe)).digest("hex"),BROWSE_PIN.windowsArtifact.exeSha256,"BINARY_CHANGED");
 for(const p of [19988,19990,19991,19992,19993,19994,19995,19996,19997])await free(p);
 fs.mkdirSync(home);const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>["PATH","SYSTEMROOT","WINDIR","COMSPEC","PATHEXT","TEMP","TMP","PROGRAMFILES","PROGRAMFILES(X86)","PROGRAMDATA"].includes(k.toUpperCase())));
 Object.assign(env,{HOME:state,USERPROFILE:state,LOCALAPPDATA:path.join(state,"local"),APPDATA:path.join(state,"roaming"),OPENCODE_BROWSER_HOME:home,OPENCODE_BROWSER_PORT:String(port),OPENCODE_BROWSER_AUTO_UPDATE:"off",OPENCODE_BROWSER_AUTOSTART:"0",OPENCODE_BROWSER_TOOLS:"plain"});
 phase="native_relay";
 ({c:relay,exit:relayExit}=launch(["serve"],env));relay.stdout.resume();
 let v;for(let i=0;i<80;i++){try{const r=await fetch("http://127.0.0.1:"+port+"/version",{signal:AbortSignal.timeout(300),redirect:"error"});if(r.ok){v=await r.json();break;}}catch{}await sleep(100);}
 assert.equal(v?.version,BROWSE_VERSION);assert.equal(v.buildId,BROWSE_PIN.buildId);assert.equal(v.pid,relay.pid);
 client=await connectBrowse(exe,{env,stop,requestTimeout:20000});
 const before=await client.call("status");assert.equal(before.connected,false);assert.equal(before.tabs.length,0);
 phase="disposable_browser";
 const req=createRequire(import.meta.url),pw=req(process.argv[3]);
 const manifest=JSON.parse(fs.readFileSync(path.join(ext,"manifest.json"),"utf8"));
 assert.equal(manifest.version,"0.4.1.379");assert(typeof manifest.key==="string","EXTENSION_KEY_MISSING");
 const extId=createHash("sha256").update(Buffer.from(manifest.key,"base64")).digest("hex").slice(0,32).replace(/[0-9a-f]/g,x=>String.fromCharCode(97+parseInt(x,16)));
 assert(!stop(),"STOP_ACTIVE");
 context=await pw.chromium.launchPersistentContext(profile,{headless:true,channel:"chromium",chromiumSandbox:true,timeout:20000,args:["--disable-extensions-except="+ext,"--load-extension="+ext],viewport:{width:1100,height:760}});
 worker=context.serviceWorkers().find(w=>w.url().startsWith("chrome-extension://"+extId+"/"));
 if(!worker)worker=await context.waitForEvent("serviceworker",{predicate:w=>w.url().startsWith("chrome-extension://"+extId+"/"),timeout:15000});
 phase="native_pair";
 ({c:pair,exit:pairExit}=launch(["pair","--wait-seconds","25"],env));
 const code=await new Promise((resolve,reject)=>{let buffer="",timer=setTimeout(()=>reject(Error("QA_PAIR_CODE_NOT_READY")),6000);pair.stdout.on("data",b=>{buffer+=b.toString();const m=/Pairing code:\s*([A-Za-z0-9-]{8,9})/.exec(buffer);if(m){clearTimeout(timer);resolve(m[1]);}if(buffer.length>8000){clearTimeout(timer);reject(Error("QA_PAIR_CODE_UNEXPECTED"));}});pair.once("close",()=>{clearTimeout(timer);reject(Error("QA_PAIR_PROCESS_CLOSED"));});});
 assert(!stop(),"STOP_ACTIVE");
 // The documented upstream native pairing link; only a freshly created synthetic profile.
 const welcome=await context.newPage();await welcome.goto("chrome-extension://"+extId+"/welcome.html#code="+encodeURIComponent(code)+"&port="+port,{waitUntil:"domcontentloaded",timeout:15000});
 let ready;
 for(let i=0;i<35;i++){assert(!stop(),"STOP_ACTIVE");const r=await client.call("status");if(r.connected&&r.extension?.connected&&r.extension.protocolCompatible&&r.extension.browsers?.length===1){ready=r;break;}await sleep(500);}
 assert(ready,"QA_NATIVE_PAIRING_NOT_CONFIRMED");assert.equal(await Promise.race([pairExit,sleep(3000).then(()=>null)]),0,"PAIR_RECEIPT_NOT_CONFIRMED");assert.equal(ready.tabs.length,0);
 const browserId=ready.extension.browsers[0].id;receipt.pairing=true;
 // Use the official settings UI in this disposable profile only. The default is one shared group.
 phase="qa_group_setting";const settings=await context.newPage();await settings.goto("chrome-extension://"+extId+"/settings.html");
 await settings.getByText("One group for all agents",{exact:true}).click({timeout:5000});
 await settings.getByText("One group per task",{exact:true}).click({timeout:5000});
 await settings.getByText("One group per task",{exact:true}).waitFor({timeout:5000});
 await settings.close();receipt.grouping="session";
 phase="cli_acceptance";
 const sentinel=await context.newPage();await sentinel.goto("about:blank");await sentinel.evaluate(()=>document.title="WA untouched QA sentinel");await sentinel.bringToFront();
 const inventory=()=>worker.evaluate(async()=>{const tabs=await chrome.tabs.query({});const task=tabs.filter(x=>/^http:\/\/127\.0\.0\.1:\d+\/qa\/wa-[a-f0-9]{24}$/.test(x.url||""));const sentinel=tabs.find(x=>x.title==="WA untouched QA sentinel");const groups=await chrome.tabGroups.query({});return {tasks:task.map(t=>({id:t.id,taskId:t.url.split("/").at(-1),active:t.active,groupId:t.groupId,group:groups.find(g=>g.id===t.groupId)?.title})),sentinel:sentinel?{id:sentinel.id,active:sentinel.active}:null,groups:groups.map(g=>g.id)};});
 const base=await inventory();assert(base.sentinel?.active,"QA_SENTINEL_NOT_ACTIVE");assert.equal(base.tasks.length,0);
 // Run the actual published fixture entry point. Its private home is inside
 // this disposable state; shared STOP still refers to the real STOP path.
 const cliHome=path.join(state,"cli-home");fs.mkdirSync(cliHome,{mode:0o700});
 const lockRoot=path.join(cliHome,".webactueel-browserengine");
 fs.mkdirSync(lockRoot,{mode:0o700});
 const pending=path.join(lockRoot,"pending.json"),privateStop=path.join(lockRoot,"STOP");
 const configPath=path.join(state,"config.json");
 fs.writeFileSync(configPath,JSON.stringify({browseExecutable:exe,browserId,buildId:BROWSE_PIN.buildId,relayPort:port,runtimeHome:home,sha256:BROWSE_PIN.windowsArtifact.exeSha256}),{flag:"wx",mode:0o600});
 const childEnv={...env,HOME:cliHome,USERPROFILE:cliHome,...(process.env.LOCALAPPDATA?{LOCALAPPDATA:process.env.LOCALAPPDATA}:{})};
 async function runCli(observe=async()=>{},taskFile){
  assert(!stop(),"STOP_ACTIVE");
  let out="",err="",finished=false;
  cli=spawn(process.execPath,[path.resolve(root,"../src/fixture.mjs"),"--scope-confirmed","--config",configPath,...(taskFile?["--task",taskFile]:[])],{env:childEnv,shell:false,windowsHide:true,stdio:["ignore","pipe","pipe"]});
  cli.on("error",()=>{});cli.stdout.on("data",b=>{out+=b.toString();});cli.stderr.on("data",b=>{err+=b.toString();});
  cliExit=new Promise(r=>cli.once("close",code=>{finished=true;r(code);}));
  const deadline=Date.now()+60000;
  while(!finished&&Date.now()<deadline){assert(!stop(),"STOP_ACTIVE");await observe();await sleep(75);}
  assert(finished,"CLI_TIMEOUT");const code=await cliExit;
  assert(out.length<100000&&err.length<100000,"UNEXPECTED_CLI_OUTPUT");
  const result=JSON.parse(out.trim());cli=null;return {code,result};
 }
 if(!taskOnly){
 // These two refusal probes use synthetic private state only.
 fs.writeFileSync(privateStop,"QA stop",{flag:"wx",mode:0o600});
 const stopped=await runCli();assert.equal(stopped.code,2);assert.equal(stopped.result.status,"BLOCKED");assert.equal(stopped.result.reason,"STOP_ACTIVE");assert.equal(fs.existsSync(pending),false);
 fs.unlinkSync(privateStop);
 const synthetic=JSON.stringify({sessionId:"synthetic-existing-task",dispatched:true,phase:"preserved"});
 fs.writeFileSync(pending,synthetic,{flag:"wx",mode:0o600});
 const locked=await runCli();assert.equal(locked.code,2);assert.equal(locked.result.status,"BLOCKED");assert.equal(fs.readFileSync(pending,"utf8"),synthetic);
 assert.equal((await inventory()).tasks.length,0);fs.unlinkSync(pending);
 receipt.refusals={stop:true,existingPendingPreserved:true,noBrowserAction:true};
 let observedLock=false,owned=null,background=true,extraTask=false;
 const {code:exitCode,result}=await runCli(async()=>{
  if(fs.existsSync(pending)){try{const l=JSON.parse(fs.readFileSync(pending,"utf8"));if(l.dispatched===true)observedLock=true;}catch{}}
  const x=await inventory();
  if(x.tasks.length>1)extraTask=true;
  for(const t of x.tasks){
   const logical="WA QA "+t.taskId,expected=(logical.length>28?logical.slice(0,27)+"…":logical)+"\u2063";
   if(t.groupId>=0&&t.group===expected){if(owned)assert.equal(t.id,owned.id,"QA_TAB_CHANGED");else owned=t;}
   if(t.active||x.sentinel?.id!==base.sentinel.id||!x.sentinel.active)background=false;
  }
 });
 const after=await inventory();
 receipt.controller=result;
 receipt.cliExitCode=exitCode;
 receipt.physical={created:!!owned,closed:!!owned&&after.tasks.length===0,sentinelPreserved:after.sentinel?.id===base.sentinel.id&&after.sentinel.active,background,groupRemoved:!!owned&&!after.groups.includes(owned.groupId)&&after.groups.length===base.groups.length};
 receipt.pending={observedDuringDispatch:observedLock,cleared:!fs.existsSync(pending)&&result.pendingCleared===true};
 assert.equal(exitCode,0,"ACTUAL_CLI_FAILED");assert.equal(result.status,"PASS_RELAY_FIXTURE",result.reason||"CONTROLLER_FAILED");
 assert.deepEqual(result.checks,["navigate","snapshot","move","type","click","scroll"]);
 assert(result.transportClosed&&result.fixtureServerClosed&&receipt.pending.observedDuringDispatch&&receipt.pending.cleared,"CLI_FINALIZATION_FAILED");
 assert(!extraTask&&Object.values(receipt.physical).every(Boolean),"PHYSICAL_CLEANUP_FAILED");
 assert.equal((await client.call("status")).tabs.length,0,"RELAY_TAB_REMAINS");
 receipt.status="PASS_NATIVE_CLI_ISOLATED";
 }
 if(publicExample||taskOnly){
  phase="public_read";
  const task=publicTask??{mode:"public-read",url:"https://www.iana.org/help/example-domains",title:"Example Domains",marker:"Example Domains"};
  const publicUrl=task.url,file=path.join(state,"public-task.json");
  fs.writeFileSync(file,JSON.stringify(task),{flag:"wx",mode:0o600});
  const inspect=()=>worker.evaluate(async url=>{
   const tabs=await chrome.tabs.query({}),groups=await chrome.tabGroups.query({});
   const matching=tabs.filter(x=>x.url===url),sentinel=tabs.find(x=>x.title==="WA untouched QA sentinel");
   return {tasks:matching.map(t=>({id:t.id,active:t.active,groupId:t.groupId,owned:groups.some(g=>g.id===t.groupId&&typeof g.title==="string"&&g.title.startsWith("WA QA wa-")&&g.title.endsWith("\u2063"))})),sentinel:sentinel?{id:sentinel.id,active:sentinel.active}:null,groups:groups.map(g=>g.id)};
  },publicUrl);
  const initial=await inspect();assert.equal(initial.tasks.length,0);
  let opened=null,foreground=false,overlap=false;
  const result=await runCli(async()=>{
   const x=await inspect();if(x.tasks.length>1)overlap=true;
   for(const t of x.tasks){
    if(t.active||x.sentinel?.id!==base.sentinel.id||!x.sentinel.active)foreground=true;
    if(t.owned&&t.groupId>=0){if(opened)assert.equal(t.id,opened.id,"PUBLIC_TAB_CHANGED");else opened=t;}
   }
  },file);
  const last=await inspect(),r=result.result;
  const textVerified=typeof r.content==="string"&&r.content.length<=12000&&r.content.includes(task.marker);
  receipt.publicRead={status:r.status,reason:r.reason??null,checks:r.checks??[],exitCode:result.code,textVerified,pendingCleared:r.pendingCleared===true,transportClosed:r.transportClosed===true,physical:{created:!!opened,closed:!!opened&&last.tasks.length===0,background:!foreground,sentinelPreserved:last.sentinel?.id===base.sentinel.id&&last.sentinel.active,groupRemoved:!!opened&&!last.groups.includes(opened.groupId)&&last.groups.length===initial.groups.length}};
  if(result.code!==0&&!taskOnly){
   receipt.publicRead.readDiagnostic=r.readDiagnostic??null;
   // The fixture is explicitly the public documentation page, in our own
   // disposable browser. Independently observe its actual text on refusal.
   const page=context.pages().find(p=>p.url()===publicUrl);
   if(page)receipt.publicRead.independent=await page.evaluate(()=>{
    const text=document.body?.innerText??"",plain=document.body?.textContent??"";
    return {ready:document.readyState,textLength:text.length,plainLength:plain.length,markerFound:text.includes("Example Domains"),plainMarkerFound:plain.includes("Example Domains"),headings:[...document.querySelectorAll("h1,h2")].slice(0,3).map(x=>(x.textContent??"").slice(0,80))};
   });
  }
  assert.equal(result.code,0,r.reason||"PUBLIC_READ_FAILED");
  assert.equal(r.status,"PASS_PUBLIC_READ");assert.deepEqual(r.checks,["navigate","read"]);
  assert(textVerified&&r.pendingCleared&&r.transportClosed&&!fs.existsSync(pending),"PUBLIC_RESULT_NOT_VERIFIED");
  assert(!overlap&&Object.values(receipt.publicRead.physical).every(Boolean),"PUBLIC_PHYSICAL_WITNESS_FAILED");
  assert.equal((await client.call("status")).tabs.length,0,"PUBLIC_TAB_REMAINS");
  receipt.status=taskOnly?"PASS_NATIVE_PUBLIC_TASK":"PASS_NATIVE_PUBLIC_READ";
  if(taskOnly){receipt.publicRead.url=publicUrl;receipt.publicRead.textLength=r.content.length;resultText=r.content;}
 }

}catch(e){receipt.status="FAIL";receipt.phase=phase;receipt.reason=String(e.message).replace(/(?:chrome-extension|https?):\/\/\S+/g,"[url]").replace(/[A-Z0-9]{4}-[A-Z0-9]{4}/g,"[redacted]").slice(0,180);process.exitCode=1;}
finally{
 cliForced=!!cli&&cli.exitCode===null&&cli.signalCode===null;
 receipt.cliProcessClosed=await end(cli,cliExit);
 if(client)try{receipt.mcpClosed=await client.close();}catch{receipt.mcpClosed=false;}
 if(context)try{await context.close();receipt.browserClosed=true;}catch{receipt.browserClosed=false;}else receipt.browserClosed=true;
 receipt.pairProcessClosed=await end(pair,pairExit);receipt.relayClosed=await end(relay,relayExit);
 if(!state)receipt.tempStateRemoved=true;
 else if(!cliForced&&receipt.cliProcessClosed&&receipt.browserClosed&&receipt.relayClosed&&receipt.pairProcessClosed&&receipt.mcpClosed!==false){
  try{fs.rmSync(state,{recursive:true,force:true});receipt.tempStateRemoved=!fs.existsSync(state);}catch{receipt.tempStateRemoved=false;}
 }
 if(claimed&&receipt.tempStateRemoved){
  try{assert.equal(JSON.parse(fs.readFileSync(runLock,"utf8")).id,id);fs.unlinkSync(runLock);receipt.runLockCleared=true;}catch{receipt.runLockCleared=false;}
 }
 if(!receipt.tempStateRemoved||claimed&&receipt.runLockCleared!==true){receipt.status="FAIL_CLEANUP";process.exitCode=1;}
 // No page content is persisted in the QA receipt. Return it only after
 // the actual task and its disposable browser/relay cleanup succeeded.
 if(claimed)fs.writeFileSync(path.join(root,"native-cli-receipt-"+id+".json"),JSON.stringify(receipt,null,2),{flag:"wx"});
 console.log(JSON.stringify({...receipt,...(receipt.status==="PASS_NATIVE_PUBLIC_TASK"?{content:resultText}:{})}));
}