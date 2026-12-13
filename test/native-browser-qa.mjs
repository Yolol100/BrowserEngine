import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import net from "node:net";
import http from "node:http";
import {spawn} from "node:child_process";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {BROWSE_PIN,BROWSE_VERSION,newSessionId,runFixture} from "../src/controller.mjs";
import {connectBrowse} from "../src/mcp-stdio.mjs";
// Standalone, explicitly approved disposable-browser test; never part of npm test.
if(process.argv.length!==4||process.argv[2]!=="--scope-confirmed"||!path.isAbsolute(process.argv[3]))throw Error("EXPLICIT_QA_SCOPE_REQUIRED");
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../.runtime");
const exe=path.join(root,"verified-windows","windows-x64","browse.exe"),ext=path.join(root,"extension");
const state=fs.mkdtempSync(path.join(root,"qa-state-")),profile=path.join(state,"chromium-profile"),home=path.join(state,"relay-home");
const stopFile=process.env.LOCALAPPDATA?path.join(process.env.LOCALAPPDATA,"BrowserControl","STOP"):null;
const stop=()=>!!stopFile&&fs.existsSync(stopFile);
const port=19997,id=newSessionId(),title="WA Browse QA "+id;
let relay,pair,client,context,server,worker,relayExit,pairExit,receipt={status:"FAIL",scope:"disposable Chromium QA profile, native Browse only"},phase="preflight";
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function launch(args,env){const c=spawn(exe,args,{env,shell:false,windowsHide:true,stdio:["ignore","pipe","pipe"]});c.on("error",()=>{});c.stderr.resume();const exit=new Promise(r=>c.once("close",code=>r(code)));return {c,exit};}
async function end(c,exit){if(!c)return true;if(c.exitCode===null&&c.signalCode===null){c.kill();await Promise.race([exit,sleep(3000)]);}return c.exitCode!==null||c.signalCode!==null;}
async function free(p){const s=net.createServer();await new Promise((resolve,reject)=>s.once("error",()=>reject(Error("BROWSE_PORT_ALREADY_IN_USE"))).listen(p,"127.0.0.1",resolve));await new Promise(r=>s.close(r));}
try{
 assert(!stop(),"STOP_ACTIVE");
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
 phase="fixture";
 server=http.createServer((req,res)=>{
  if(req.method!=="GET"||req.url!=="/qa/"+id){res.writeHead(404).end();return;}
  res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'"});
  res.end('<!doctype html><meta charset=utf-8><title>'+title+'</title><style>body{font:18px system-ui;min-height:2600px}input,button{padding:12px;margin:8px}</style><h1>'+title+'</h1><p id="wa-marker">'+id+'</p><label>Fixture input <input id="field"></label><button id="go">Fixture click</button><p id="result">Waiting</p><script>document.body.dataset.moves=0;document.body.dataset.clicks=0;document.body.dataset.wheels=0;document.addEventListener("pointermove",e=>{if(e.isTrusted)document.body.dataset.moves=Number(document.body.dataset.moves)+1});document.addEventListener("wheel",e=>{if(e.isTrusted)document.body.dataset.wheels=Number(document.body.dataset.wheels)+1});document.querySelector("#go").onclick=e=>{if(e.isTrusted){document.body.dataset.clicks=Number(document.body.dataset.clicks)+1;document.querySelector("#result").textContent=document.querySelector("#field").value}}</script>');
 });
 await new Promise((resolve,reject)=>server.once("error",reject).listen(0,"127.0.0.1",resolve));
 const url="http://127.0.0.1:"+server.address().port+"/qa/"+id;
 const sentinel=await context.newPage();await sentinel.goto("about:blank");await sentinel.evaluate(()=>document.title="WA untouched QA sentinel");await sentinel.bringToFront();
 const inventory=()=>worker.evaluate(async ({url})=>{const tabs=await chrome.tabs.query({});const t=tabs.find(x=>x.url===url);const sentinel=tabs.find(x=>x.title==="WA untouched QA sentinel");const groups=await chrome.tabGroups.query({});return {task:t?{id:t.id,active:t.active,groupId:t.groupId,group:groups.find(g=>g.id===t.groupId)?.title}:null,sentinel:sentinel?{id:sentinel.id,active:sentinel.active}:null,groups:groups.length};},{url});
 const base=await inventory();assert(base.sentinel?.active,"QA_SENTINEL_NOT_ACTIVE");assert.equal(base.task,null);
 let owned,physical={created:false,closed:false,sentinelPreserved:false,background:false,groupRemoved:false},calls=0;
 const call=async(name,args)=>{calls++;const r=await client.call(name,args);
  if(name==="tabs"&&args.action==="new"){
   const logical="WA QA "+id,expected=(logical.length>28?logical.slice(0,27)+"…":logical)+"\u2063";let x;for(let i=0;i<20;i++){x=await inventory();if(x.task?.groupId>=0&&x.task.group===expected)break;await sleep(100);}assert(x.task&&x.task.groupId>=0&&x.task.group===expected,"NATIVE_GROUP_NOT_VERIFIED");owned=x.task;physical.created=true;physical.background=!x.task.active&&x.sentinel?.id===base.sentinel.id&&x.sentinel.active;assert(physical.background,"BACKGROUND_NOT_VERIFIED");
  }
  if(name==="tabs"&&args.action==="close"){
   const x=await inventory();physical.closed=x.task===null;physical.sentinelPreserved=x.sentinel?.id===base.sentinel.id&&x.sentinel.active;physical.groupRemoved=x.groups===base.groups;
  }
  return r;
 };
 const result=await runFixture({call,spec:{url,title,browserId,sessionId:id,buildId:v.buildId,relayPort:port,relayInstance:v.instanceId,relayPid:v.pid},stop,record:x=>{fs.writeFileSync(path.join(state,"task-receipt.json"),JSON.stringify(x));}});
 receipt.controller=result;receipt.physical=physical;receipt.mcpCalls=calls;
 assert.equal(result.status,"PASS_RELAY_FIXTURE",result.reason||"CONTROLLER_FAILED");
 assert(physical.created&&physical.closed&&physical.sentinelPreserved&&physical.background&&physical.groupRemoved,"PHYSICAL_CLEANUP_FAILED");
 receipt.status="PASS_NATIVE_ISOLATED_BROWSER";
}catch(e){receipt.phase=phase;receipt.reason=String(e.message).replace(/(?:chrome-extension|https?):\/\/\S+/g,"[url]").replace(/[A-Z0-9]{4}-[A-Z0-9]{4}/g,"[redacted]").slice(0,180);process.exitCode=1;}
finally{
 if(client)try{receipt.mcpClosed=await client.close();}catch{receipt.mcpClosed=false;}
 if(context)try{await context.close();receipt.browserClosed=true;}catch{receipt.browserClosed=false;}else receipt.browserClosed=true;
 receipt.pairProcessClosed=await end(pair,pairExit);receipt.relayClosed=await end(relay,relayExit);
 if(server)await new Promise(r=>{server.close(r);server.closeAllConnections();});
 receipt.fixtureClosed=!server?.listening;
 if(receipt.browserClosed&&receipt.relayClosed&&receipt.pairProcessClosed&&receipt.mcpClosed!==false){fs.rmSync(state,{recursive:true,force:true});receipt.tempStateRemoved=!fs.existsSync(state);}
 if(!receipt.tempStateRemoved){receipt.status="FAIL_CLEANUP";process.exitCode=1;}
 fs.writeFileSync(path.join(root,"native-browser-receipt-"+id+".json"),JSON.stringify(receipt,null,2),{flag:"wx"});
 console.log(JSON.stringify(receipt));
}