import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import http from "node:http";
import { createHash,randomBytes } from "node:crypto";
import { runTask,newSessionId,BROWSE_PIN,BROWSE_VERSION,parsePublicTask } from "./controller.mjs";
import { connectBrowse } from "./mcp-stdio.mjs";
import { verifyLocalRelay } from "./relay-identity.mjs";
const check=(ok,code)=>{if(!ok)throw Error(code);};
const allowedEnv=new Set(["PATH","PATHEXT","SYSTEMROOT","WINDIR","COMSPEC","HOME","USERPROFILE","LOCALAPPDATA","APPDATA","TEMP","TMP","TMPDIR","LANG","USERNAME","USER","XDG_CONFIG_HOME","XDG_DATA_HOME","XDG_RUNTIME_DIR","PROGRAMFILES","PROGRAMFILES(X86)","PROGRAMDATA"]);
let client,server,request,claimed=false,transportAttempted=false,finished=false,pending,stopFile,output={status:"BLOCKED"};
const id=newSessionId();
try{
  check((process.argv.length===5||process.argv.length===7&&process.argv[5]==="--task")&&process.argv[2]==="--scope-confirmed"&&process.argv[3]==="--config","EXPLICIT_LOCAL_SCOPE_REQUIRED");
  if(process.argv.length===7){const file=process.argv[6];check(path.isAbsolute(file)&&fs.statSync(file).size<=8192,"INVALID_PUBLIC_TASK_FILE");request=parsePublicTask(JSON.parse(fs.readFileSync(file,"utf8")));}
  const config=JSON.parse(fs.readFileSync(process.argv[4],"utf8"));
  check(Object.keys(config).sort().join(",")==="browseExecutable,browserId,buildId,relayPort,runtimeHome,sha256","INVALID_LOCAL_CONFIG");
  check(typeof config.browseExecutable==="string"&&path.isAbsolute(config.browseExecutable)&&/^browse(?:\.exe)?$/i.test(path.basename(config.browseExecutable))&&/^[a-f0-9]{64}$/i.test(config.sha256),"REVIEWED_BINARY_REQUIRED");
  check(config.buildId===BROWSE_PIN.buildId&&config.sha256.toLowerCase()===BROWSE_PIN.windowsArtifact.exeSha256&&typeof config.browserId==="string"&&/^[A-Za-z0-9._-]{1,128}$/.test(config.browserId)&&Number.isInteger(config.relayPort)&&config.relayPort>=1024&&config.relayPort<=65535&&typeof config.runtimeHome==="string"&&path.isAbsolute(config.runtimeHome),"REVIEWED_RUNTIME_REQUIRED");
  const runtimeHome=fs.realpathSync(config.runtimeHome);
  check(fs.lstatSync(config.runtimeHome).isDirectory()&&!fs.lstatSync(config.runtimeHome).isSymbolicLink()&&/^qa-state-[A-Za-z0-9-]+$/.test(path.basename(runtimeHome)),"DEDICATED_RUNTIME_REQUIRED");
  const executable=fs.realpathSync(config.browseExecutable);
  check(fs.statSync(executable).isFile()&&createHash("sha256").update(fs.readFileSync(executable)).digest("hex")===config.sha256.toLowerCase(),"BINARY_HASH_CHANGED");
  const root=path.join(os.homedir(),".webactueel-browserengine");
  fs.mkdirSync(root,{recursive:true,mode:0o700});
  const rootInfo=fs.lstatSync(root);
  check(rootInfo.isDirectory()&&!rootInfo.isSymbolicLink(),"PRIVATE_STATE_REQUIRED");
  if(process.platform!=="win32")check(rootInfo.uid===process.getuid()&&(rootInfo.mode&0o077)===0,"PRIVATE_STATE_REQUIRED");
  pending=path.join(root,"pending.json");stopFile=path.join(root,"STOP");
  const stop=()=>fs.existsSync(stopFile)||(process.platform==="win32"&&!!process.env.LOCALAPPDATA&&fs.existsSync(path.join(process.env.LOCALAPPDATA,"BrowserControl","STOP")));
  check(!stop(),"STOP_ACTIVE");
  try{fs.writeFileSync(pending,JSON.stringify({sessionId:id,phase:"preflight",dispatched:false}),{flag:"wx",mode:0o600});claimed=true;}
  catch(e){if(e?.code==="EEXIST")throw Error("EXISTING_PENDING_TASK");throw e;}
  const record=value=>{
    check(fs.lstatSync(pending).isFile()&&!fs.lstatSync(pending).isSymbolicLink()&&JSON.parse(fs.readFileSync(pending,"utf8")).sessionId===id,"PENDING_RECORD_CHANGED");
    const tmp=pending+"."+randomBytes(6).toString("hex")+".tmp";
    try{fs.writeFileSync(tmp,JSON.stringify(value),{flag:"wx",mode:0o600});fs.renameSync(tmp,pending);}
    finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
  };
  const title=request?request.title:"WA Browse QA "+id;
  if(!request){
  const markup='<!doctype html><meta charset="utf-8"><title>'+title+'</title><style>body{font:18px system-ui;min-height:2200px}input,button{padding:12px;margin:8px}</style><h1>'+title+'</h1><p id="wa-marker">'+id+'</p><label>Fixture input<input id="field"></label><button id="go">Fixture click</button><p id="result">Waiting</p><script>document.body.dataset.moves=0;document.body.dataset.clicks=0;document.body.dataset.wheels=0;document.addEventListener("wheel",e=>{if(e.isTrusted)document.body.dataset.wheels=Number(document.body.dataset.wheels)+1});document.addEventListener("pointermove",e=>{if(e.isTrusted)document.body.dataset.moves=Number(document.body.dataset.moves)+1});document.querySelector("#go").onclick=e=>{if(e.isTrusted){document.body.dataset.clicks=Number(document.body.dataset.clicks)+1;document.querySelector("#result").textContent=document.querySelector("#field").value}}</script>';
  server=http.createServer((req,res)=>{
    if(req.method!=="GET"||req.url!=="/qa/"+id){res.writeHead(404).end();return;}
    res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'"}).end(markup);
  });
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
  }
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>allowedEnv.has(k.toUpperCase())));
  Object.assign(env,{OPENCODE_BROWSER_HOME:runtimeHome,OPENCODE_BROWSER_PORT:String(config.relayPort),OPENCODE_BROWSER_AUTOSTART:"0",OPENCODE_BROWSER_AUTO_UPDATE:"off",OPENCODE_BROWSER_TOOLS:"plain"});
  const response=await fetch("http://127.0.0.1:"+config.relayPort+"/version",{signal:AbortSignal.timeout(3000),redirect:"error"});
  check(response.ok,"REVIEWED_RELAY_REQUIRED");const v=await response.json();
  check(v.version===BROWSE_VERSION&&v.buildId===config.buildId&&typeof v.instanceId==="string"&&Number.isSafeInteger(v.pid),"REVIEWED_RELAY_REQUIRED");
  verifyLocalRelay(runtimeHome,config.relayPort,v);
  check(!stop(),"STOP_ACTIVE");
  transportAttempted=true;
  client=await connectBrowse(executable,{env,stop});
  output=await runTask({call:client.call,spec:{url:request?request.url:"http://127.0.0.1:"+server.address().port+"/qa/"+id,title,browserId:config.browserId,sessionId:id,buildId:config.buildId,relayPort:config.relayPort,relayInstance:v.instanceId,relayPid:v.pid,...(request?{request}:{})},stop,record});
}catch(e){
  const message=String(e?.message||"ERROR");
  const safePreDispatch=claimed&&!client&&(!transportAttempted||e?.startupClosed===true);
  output={status:claimed&&!safePreDispatch?"PRESERVED_NO_REPLAY":"BLOCKED",reason:/^[A-Z0-9_:-]{1,100}$/.test(message)?message:"LOCAL_PREFLIGHT_OR_TRANSPORT_FAILED",sessionId:id,...(safePreDispatch?{dispatched:false,transportClosed:true}:{})};
}
finally{
  if(client)try{output.transportClosed=await client.close();}catch{output.transportClosed=false;}
  if(server)await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
  output.fixtureServerClosed=!server?.listening;
  finished=["PASS_RELAY_FIXTURE","PASS_PUBLIC_READ"].includes(output.status)&&output.transportClosed===true&&output.fixtureServerClosed===true;
  // A proved pre-dispatch refusal is not an unfinished browser action. Keep
  // the recovery record only for uncertainty or an actual dispatched task.
  const refusedBeforeDispatch=output.status==="BLOCKED"&&output.dispatched===false&&output.transportClosed===true&&output.fixtureServerClosed===true;
  if(claimed&&(finished||refusedBeforeDispatch)){
    try{const value=JSON.parse(fs.readFileSync(pending,"utf8"));check(value.sessionId===id&&(finished?value.phase==="complete":value.dispatched===false),"PENDING_RECORD_CHANGED");fs.unlinkSync(pending);output.pendingCleared=true;}
    catch{finished=false;output.reason="PENDING_RECORD_NOT_CLEARED";}
  }
  if(!finished&&["PASS_RELAY_FIXTURE","PASS_PUBLIC_READ"].includes(output.status)){output.status="PRESERVED_NO_REPLAY";delete output.content;}
  console.log(JSON.stringify(output));process.exitCode=finished?0:2;
}
