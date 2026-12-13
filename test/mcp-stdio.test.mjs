import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { connectBrowse } from "../src/mcp-stdio.mjs";

const mock=String.raw`const readline=require("node:readline");
const fs=require("node:fs");
const mode=process.env.WA_TEST_MODE;
const schema=Object.fromEntries(["status","tabs","snapshot","hover","fill","click","scroll","eval"].map(name=>[name,{name,inputSchema:{properties:Object.fromEntries((name==="tabs"?["action","id","group","browser","allowedOrigins","keepOpen","tab"]:name==="status"?[]:name==="eval"?["tab","expression"]:["tab"]).map(k=>[k,{}]))}}]));
const reply=(id,result)=>console.log(JSON.stringify({jsonrpc:"2.0",id,result}));
readline.createInterface({input:process.stdin}).on("line",line=>{
  const m=JSON.parse(line);
  if(m.method==="initialize")return reply(m.id,{protocolVersion:"2025-06-18",serverInfo:{name:"browse",version:mode==="wrong-version"?"0.0.0":"0.4.1-dev.379"}});
  if(m.method==="tools/list"){if(mode==="missing-tool")delete schema.eval;return reply(m.id,{tools:Object.values(schema)});}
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
test("unstructured or error replies do not become effects",async()=>{for(const mode of ["unstructured","denied"])await fixture(mode,async(open,calls)=>{const c=await open();await assert.rejects(c.call("click",{}),/MCP_EFFECT_UNVERIFIED/);assert.deepEqual(calls(),["click"]);});});
test("uncertain timeout is not automatically replayed",async()=>fixture("timeout",async(open,calls)=>{const c=await open();await assert.rejects(c.call("click",{}),/RPC_OUTCOME_UNCERTAIN/);await assert.rejects(c.call("status"),/TRANSPORT_POISONED/);assert.deepEqual(calls(),["click"]);}));
test("STOP refuses dispatch",async()=>fixture("normal",async(open,calls)=>{let stopped=false;const c=await open({stop:()=>stopped});stopped=true;await assert.rejects(c.call("status"),/STOP_OR_TRANSPORT_CLOSED/);assert.deepEqual(calls(),[]);}));

for(const [mode,reason] of [["bad-frame","INVALID_JSONRPC_FRAME"],["oversize","JSONRPC_FRAME_TOO_LARGE"],["wrong-id","INVALID_JSONRPC_RESPONSE"]])test("poison transport on "+mode,async()=>fixture(mode,async(open,calls)=>{const c=await open();await assert.rejects(c.call("click",{}),new RegExp(reason));await assert.rejects(c.call("status"),/TRANSPORT_POISONED/);assert.deepEqual(calls(),["click"]);}));

test("missing executable settles startup without browser task dispatch",async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"wa-mcp-missing-"));
 try{await assert.rejects(connectBrowse(path.join(root,"absent-browse"),{env:{},requestTimeout:1000}),e=>e.message==="TRANSPORT_LOST"&&e.startupClosed===true);}
 finally{fs.rmdirSync(root);}
});

test("an injected synchronous transport failure does not prove no child exists",async()=>{
 const error=Object.assign(Error("synthetic injected startup error"),{code:"UNKNOWN",syscall:"spawn"});
 await assert.rejects(connectBrowse(process.execPath,{spawnProcess:()=>{throw error;}}),e=>e.message==="TRANSPORT_LOST"&&e.startupClosed===false);
});
