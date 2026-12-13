import { spawn } from "node:child_process";
import { isAbsolute } from "node:path";
import { readFileSync } from "node:fs";
import { BROWSE_VERSION, requiredTools } from "./controller.mjs";
const check=(ok,code)=>{if(!ok)throw Error(code);};
const VERSION=JSON.parse(readFileSync(new URL("../package.json",import.meta.url),"utf8")).version;
const MAX_FRAME=4*1024*1024;
// A single, bounded local stdio connection. Unknown effects permanently poison this client.
export async function connectBrowse(executable,{env={},stop=()=>false,requestTimeout=30000,spawnProcess=spawn,allowHandoff=false,allowFixturePreview=false,fixtureDiagnostic}={}){
  check(isAbsolute(executable)&&!stop(),"LOCAL_EXECUTABLE_REQUIRED");
  let child;
  try{
    child=spawnProcess(executable,["mcp","--tools","plain"],{shell:false,windowsHide:true,stdio:["pipe","pipe","pipe"],env});
  }catch(cause){
    // Windows may throw UNKNOWN synchronously from native spawn for an
    // invalid .exe (no child handle or protocol initialization is created).
    // Only the actual Node spawn API's synchronous OS startup rejection is
    // proof of no child. Never infer this for an injected transport.
    const e=Error(cause?.code==="EACCES"?"LOCAL_EXECUTABLE_DENIED":"TRANSPORT_LOST");
    e.startupClosed=spawnProcess===spawn&&cause?.syscall==="spawn"&&typeof cause.code==="string";
    throw e;
  }
  let id=0,ended=false,exitCode=null,fault,closing,parts=[],bytes=0;
  const pending=new Map();
  function fail(reason){
    fault??=reason;parts=[];bytes=0;
    for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error(reason));}
    pending.clear();
  }
  child.stderr.resume();
  child.stdin.on("error",()=>{if(!closing)fail("TRANSPORT_LOST");});
  child.on("error",e=>fail(e.code==="EACCES"?"LOCAL_EXECUTABLE_DENIED":"TRANSPORT_LOST"));
  const exited=new Promise(resolve=>child.once("close",code=>{ended=true;exitCode=code;if(pending.size)fail("TRANSPORT_LOST");resolve(true);}));
  function frame(buf){
    let m;try{m=JSON.parse(buf.toString("utf8"));}catch{fail("INVALID_JSONRPC_FRAME");return;}
    if(!m||typeof m!=="object"||Array.isArray(m)||m.jsonrpc!=="2.0"){fail("INVALID_JSONRPC_FRAME");return;}
    if(typeof m.method==="string"){
      if(Object.hasOwn(m,"result")||Object.hasOwn(m,"error")){fail("INVALID_JSONRPC_FRAME");return;}
      if(Object.hasOwn(m,"id")){
        // No server-initiated data access. Only protocol ping is supported.
        const response=m.method==="ping"?{result:{}}:{error:{code:-32601,message:"Method not supported"}};
        child.stdin.write(JSON.stringify({jsonrpc:"2.0",id:m.id,...response})+"\n");
      }
      return;
    }
    const p=pending.get(m.id),hasError=Object.hasOwn(m,"error"),hasResult=Object.hasOwn(m,"result");
    if(!p||hasError===hasResult){fail("INVALID_JSONRPC_RESPONSE");return;}
    pending.delete(m.id);clearTimeout(p.timer);
    if(hasError){fail("RPC_REJECTED");p.reject(Error("RPC_REJECTED"));}
    else p.resolve(m.result);
  }
  child.stdout.on("data",chunk=>{
    if(fault||ended)return;
    let start=0;
    while(start<chunk.length&&!fault){
      const end=chunk.indexOf(10,start),limit=end===-1?chunk.length:end;
      const part=chunk.subarray(start,limit);bytes+=part.length;
      if(bytes>MAX_FRAME){fail("JSONRPC_FRAME_TOO_LARGE");return;}
      if(part.length)parts.push(part);
      if(end===-1)return;
      const buf=Buffer.concat(parts,bytes);parts=[];bytes=0;frame(buf);start=end+1;
    }
  });
  function request(method,params){
    check(!fault,"TRANSPORT_POISONED");
    check(!ended&&!closing&&!stop(),"STOP_OR_TRANSPORT_CLOSED");
    check(pending.size===0,"MCP_REQUEST_BUSY");
    const key=++id;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>fail("RPC_OUTCOME_UNCERTAIN"),requestTimeout);
      pending.set(key,{resolve,reject,timer});
      child.stdin.write(JSON.stringify({jsonrpc:"2.0",id:key,method,params})+"\n",err=>{if(err)fail("TRANSPORT_LOST");});
    });
  }
  async function waitExit(ms){
    let timer;try{return await Promise.race([exited,new Promise(resolve=>{timer=setTimeout(()=>resolve(false),ms);})]);}
    finally{clearTimeout(timer);}
  }
  function close(){
    if(closing)return closing;
    closing=(async()=>{
      child.stdin.end();
      const graceful=await waitExit(35000);
      if(!graceful&&!ended){child.kill();await waitExit(3000);}
      return graceful&&ended&&exitCode===0;
    })();
    return closing;
  }
  try{
    const info=await request("initialize",{protocolVersion:"2025-06-18",capabilities:{},clientInfo:{name:"Webactueel BrowserEngine",version:VERSION}});
    check(info?.serverInfo?.name==="browse"&&info.serverInfo.version===BROWSE_VERSION&&info.protocolVersion==="2025-06-18","BROWSE_VERSION_REVIEW_REQUIRED");
    child.stdin.write(JSON.stringify({jsonrpc:"2.0",method:"notifications/initialized"})+"\n");
    const listed=await request("tools/list",{});check(Array.isArray(listed?.tools),"MCP_TOOL_LIST_REQUIRED");
    const schema=new Map(listed.tools.map(t=>[t.name,t.inputSchema?.properties||{}]));
    check(requiredTools.every(t=>schema.has(t)),"MCP_CONTRACT_CHANGED");
    if(allowHandoff)check(["tab","message","timeoutSeconds"].every(k=>Object.hasOwn(schema.get("handoff")??{},k)),"HANDOFF_CONTRACT_CHANGED");
    if(allowFixturePreview)check(["tab","format","scale"].every(k=>Object.hasOwn(schema.get("screenshot")??{},k)),"SCREENSHOT_CONTRACT_CHANGED");
    check(["action","id","group","browser","allowedOrigins","keepOpen","tab"].every(k=>Object.hasOwn(schema.get("tabs"),k))&&["snapshot","hover","fill","click","scroll","eval"].every(k=>Object.hasOwn(schema.get(k),"tab"))&&Object.hasOwn(schema.get("eval"),"expression"),"MCP_SCHEMA_CHANGED");
    const call=async(name,args={})=>{
      check(requiredTools.includes(name)||(allowHandoff&&name==="handoff")||(allowFixturePreview&&name==="screenshot"),"TOOL_NOT_ALLOWED");
      if(name==="screenshot")check(Object.keys(args).sort().join(",")==="format,scale,tab"&&Number.isSafeInteger(args.tab)&&args.tab>0&&args.format==="png"&&args.scale==="css","SCREENSHOT_SCOPE_REQUIRED");
      const r=await request("tools/call",{name,arguments:args});
      if(name==="screenshot"){
        const items=Array.isArray(r?.content)?r.content:[],pic=items.find(x=>x.type==="image"),note=items.find(x=>x.type==="text");
        try{check(r?.isError!==true&&items.length===2&&pic?.mimeType==="image/png"&&typeof pic.data==="string"&&pic.data.length<=2700000&&typeof note?.text==="string"&&note.text.length<=2048,"SCREENSHOT_UNVERIFIED");const m=JSON.parse(note.text),png=Buffer.from(pic.data,"base64");check(m.format==="png"&&Number.isSafeInteger(m.width)&&Number.isSafeInteger(m.height)&&png.length>=33&&png.length<=2000000,"SCREENSHOT_UNVERIFIED");return {png,width:m.width,height:m.height}}catch{fail("SCREENSHOT_UNVERIFIED");throw Error("SCREENSHOT_UNVERIFIED")}
      }
      if(name==="snapshot"&&r?.isError!==true&&Array.isArray(r?.content)&&r.content.length===1&&r.content[0].type==="text"&&typeof r.content[0].text==="string"&&r.content[0].text.length<=1000000)return {text:r.content[0].text};
      if(r?.isError===true||!r?.structuredContent||typeof r.structuredContent!=="object"||Array.isArray(r.structuredContent)){
        if(typeof fixtureDiagnostic==="function"){
          const message=Array.isArray(r?.content)?r.content.filter(x=>x.type==="text"&&typeof x.text==="string").map(x=>x.text).join(" ").slice(0,8000):"";
          const classes=[["ELEMENT_UNSTABLE",/keeps moving|animating|not stable/i],["ELEMENT_COVERED",/can.t reach|on top of|hit.test|covered/i],["ELEMENT_HIDDEN",/not visible|no visible box/i],["DOCUMENT_DETACHED",/document changed|detaching|notconnected/i],["ACTION_TIMEOUT",/timed? out|timeout|deadline/i],["BACKGROUND_OR_FOCUS",/background|hidden|focus/i],["DEBUGGER_OR_PROTOCOL",/debugger|cdp|protocol error/i],["REFUSED",/refus|blocked|handoff|read.only/i]];
          fixtureDiagnostic({tool:name,code:classes.find(x=>x[1].test(message))?.[0]??(r?.isError===true?"UNCLASSIFIED_ERROR":"UNSTRUCTURED_RESPONSE"),isError:r?.isError===true,...(name==="handoff"&&["continued","timeout","closed","cancelled"].includes(r?.structuredContent?.outcome)?{outcome:r.structuredContent.outcome}:{})});
        }
        fail("MCP_EFFECT_UNVERIFIED");throw Error("MCP_EFFECT_UNVERIFIED");
      }
      return r.structuredContent;
    };
    return {call,close};
  }catch(e){
    // Initialization and tool discovery cannot dispatch a browser task. Report
    // a settled startup child separately from successful browser-task cleanup.
    await close();e.startupClosed=ended;throw e;
  }
}
