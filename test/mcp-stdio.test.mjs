import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn,spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { connectBrowse } from "../src/mcp-stdio.mjs";

const mock=String.raw`const readline=require("node:readline");
const fs=require("node:fs");
const mode=process.env.WA_TEST_MODE;
const schema=Object.fromEntries(["status","session_new","execute","session_delete"].map(name=>[name,{name,inputSchema:{properties:Object.fromEntries((name==="session_new"?["id","browser","allowedOrigins"]:name==="execute"?["session","code","timeoutMs"]:name==="session_delete"?["id"]:[]).map(k=>[k,{}]))}}]));
const reply=(id,result)=>console.log(JSON.stringify({jsonrpc:"2.0",id,result}));
readline.createInterface({input:process.stdin}).on("line",line=>{
  const m=JSON.parse(line);
  if(m.method==="initialize")return reply(m.id,{protocolVersion:"2025-06-18",serverInfo:{name:"browse",version:mode==="wrong-version"?"0.0.0":"0.4.0"}});
  if(m.method==="tools/list"){if(mode==="missing-tool")delete schema.execute;return reply(m.id,{tools:Object.values(schema)});}
  if(m.method==="tools/call"){
    fs.appendFileSync(process.env.WA_TEST_LOG,m.params.name+"\n");
    if(mode==="timeout")return;
    if(mode==="bad-frame"){process.stdout.write("not json\n");return;}
    if(mode==="oversize"){process.stdout.write("x".repeat(4*1024*1024+1));return;}
    if(mode==="wrong-id")return reply(m.id+1,{structuredContent:{ok:true}});
    if(mode==="denied")return reply(m.id,{isError:true,content:[{type:"text",text:"private data should not be echoed"}]});
    if(mode==="unstructured")return reply(m.id,{content:[{type:"text",text:"not proof"}]});
    reply(m.id,{structuredContent:{ok:true,name:m.params.name}});
  }
});
`;
async function fixture(mode,fn){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"wa-mcp-transport-"));
  const mockFile=path.join(root,"mock-browse.cjs"),log=path.join(root,"calls.log");
  fs.writeFileSync(mockFile,mock,{mode:0o600,flag:"wx"});fs.writeFileSync(log,"",{flag:"wx"});
  const env={...Object.fromEntries(Object.entries(process.env).filter(([k])=>["PATH","SYSTEMROOT","WINDIR","COMSPEC","PATHEXT","TEMP","TMP"].includes(k.toUpperCase()))),WA_TEST_MODE:mode,WA_TEST_LOG:log};
  let client;
  try{
    const open=async(options={})=>{client=await connectBrowse(process.execPath,{env,requestTimeout:1000,spawnProcess:(exe,args,opts)=>spawn(exe,[mockFile,...args],opts),...options});return client;};
    await fn(open,()=>fs.readFileSync(log,"utf8").trim().split("\n").filter(Boolean));
  }finally{if(client)await client.close();fs.rmSync(root,{recursive:true,force:true});}
}
test("MCP handshake, schema, structured reply, graceful transport close",async()=>fixture("normal",async(open,calls)=>{
 const c=await open();assert.deepEqual(await c.call("status"),{ok:true,name:"status"});
 await assert.rejects(c.call("session_adopt",{tabId:5}),/TOOL_NOT_ALLOWED/);
 assert.deepEqual(calls(),["status"]);assert.equal(await c.close(),true);
}));
test("wrong runtime version is refused",async()=>fixture("wrong-version",async(open,calls)=>{await assert.rejects(open(),/BROWSE_VERSION_REVIEW_REQUIRED/);assert.deepEqual(calls(),[]);}));
test("missing MCP capability is refused",async()=>fixture("missing-tool",async(open,calls)=>{await assert.rejects(open(),/MCP_CONTRACT_CHANGED/);assert.deepEqual(calls(),[]);}));
test("unstructured or error replies do not become effects",async()=>{for(const mode of ["unstructured","denied"])await fixture(mode,async(open,calls)=>{const c=await open();await assert.rejects(c.call("execute",{}),/MCP_EFFECT_UNVERIFIED/);assert.deepEqual(calls(),["execute"]);});});
test("uncertain timeout is not automatically replayed",async()=>fixture("timeout",async(open,calls)=>{const c=await open();await assert.rejects(c.call("execute",{}),/RPC_OUTCOME_UNCERTAIN/);await assert.rejects(c.call("status"),/TRANSPORT_POISONED/);assert.deepEqual(calls(),["execute"]);}));
test("STOP refuses dispatch",async()=>fixture("normal",async(open,calls)=>{let stopped=false;const c=await open({stop:()=>stopped});stopped=true;await assert.rejects(c.call("status"),/STOP_OR_TRANSPORT_CLOSED/);assert.deepEqual(calls(),[]);}));

for(const [mode,reason] of [["bad-frame","INVALID_JSONRPC_FRAME"],["oversize","JSONRPC_FRAME_TOO_LARGE"],["wrong-id","INVALID_JSONRPC_RESPONSE"]])test("poison transport on "+mode,async()=>fixture(mode,async(open,calls)=>{const c=await open();await assert.rejects(c.call("execute",{}),new RegExp(reason));await assert.rejects(c.call("status"),/TRANSPORT_POISONED/);assert.deepEqual(calls(),["execute"]);}));

test("missing executable settles startup without browser task dispatch",async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"wa-mcp-missing-"));
 try{await assert.rejects(connectBrowse(path.join(root,"absent-browse"),{env:{},requestTimeout:1000}),e=>e.message==="TRANSPORT_LOST"&&e.startupClosed===true);}
 finally{fs.rmdirSync(root);}
});

for(const scenario of ["invalid-config","invalid-executable"]){
 test("fixture CLI releases only known pre-dispatch failure: "+scenario,()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"wa-cli-preflight-"));
  const home=path.join(root,"home"),exe=path.join(root,process.platform==="win32"?"browse.exe":"browse"),cfg=path.join(root,"config.json");
  fs.mkdirSync(home,{mode:0o700});
  try{
   const dummy=Buffer.from("Synthetic test data, deliberately not an executable.\n");
   fs.writeFileSync(exe,dummy,{flag:"wx",mode:0o600});
   const config={browseExecutable:exe,sha256:createHash("sha256").update(dummy).digest("hex"),browserId:"qa-browser",buildId:"reviewed-build"};
   if(scenario==="invalid-config")delete config.buildId;
   fs.writeFileSync(cfg,JSON.stringify(config),{flag:"wx",mode:0o600});
   const env={...Object.fromEntries(Object.entries(process.env).filter(([k])=>["PATH","SYSTEMROOT","WINDIR","COMSPEC","PATHEXT","TEMP","TMP","TMPDIR"].includes(k.toUpperCase()))),HOME:home,USERPROFILE:home};
   const run=spawnSync(process.execPath,[fileURLToPath(new URL("../src/fixture.mjs",import.meta.url)),"--scope-confirmed","--config",cfg],{env,encoding:"utf8",timeout:15000});
   assert.equal(run.status,2);
   const result=JSON.parse(run.stdout.trim());
   assert.equal(result.status,"BLOCKED");
   assert.equal(fs.existsSync(path.join(home,".webactueel-browserengine","pending.json")),false);
   if(scenario==="invalid-config")assert.equal(result.reason,"INVALID_LOCAL_CONFIG");
   else{
    assert.ok(["LOCAL_EXECUTABLE_DENIED","TRANSPORT_LOST"].includes(result.reason));
    assert.equal(result.dispatched,false);
    assert.equal(result.pendingCleared,true);
    assert.equal(result.transportClosed,true);
    assert.equal(result.fixtureServerClosed,true);
   }
  }finally{fs.rmSync(root,{recursive:true});}
 });
}

test("an injected synchronous transport failure does not prove no child exists",async()=>{
 const error=Object.assign(Error("synthetic injected startup error"),{code:"UNKNOWN",syscall:"spawn"});
 await assert.rejects(connectBrowse(process.execPath,{spawnProcess:()=>{throw error;}}),e=>e.message==="TRANSPORT_LOST"&&e.startupClosed===false);
});
