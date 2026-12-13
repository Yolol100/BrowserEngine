import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { isAbsolute } from "node:path";
import { BROWSE_VERSION, requiredTools } from "./controller.mjs";
const check=(ok,code)=>{if(!ok)throw Error(code);};
// Only an operator-selected absolute, hash-verified executable is passed by fixture.mjs.
// No shell, arbitrary command, secrets forwarding, or automatic reconnect.
export async function connectBrowse(executable, {env={},stop=()=>false,requestTimeout=30000,spawnProcess=spawn}={}){
  check(isAbsolute(executable)&&!stop(),"LOCAL_EXECUTABLE_REQUIRED");
  const child=spawnProcess(executable,["mcp"],{shell:false,windowsHide:true,stdio:["pipe","pipe","pipe"],env});
  child.stderr.resume();child.stdin.on("error",()=>{});
  const lines=createInterface({input:child.stdout,crlfDelay:Infinity});
  let id=0,ended=false,closing=false,exitCode=null;
  const pending=new Map();
  const failAll=()=>{for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error("TRANSPORT_LOST"));}pending.clear();};
  child.on("error",()=>{ended=true;failAll();});
  const exited=new Promise(resolve=>child.once("close",(code)=>{ended=true;exitCode=code;failAll();resolve(code);}));
  lines.on("line",line=>{
    if(line.length>4*1024*1024){failAll();return;}
    let m;try{m=JSON.parse(line)}catch{return;}
    const p=pending.get(m.id);if(!p)return;
    pending.delete(m.id);clearTimeout(p.timer);
    if(m.error)p.reject(Error("RPC_REJECTED"));else p.resolve(m.result);
  });
  function request(method,params){
    check(!ended&&!closing&&!stop(),"STOP_OR_TRANSPORT_CLOSED");
    const key=++id;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{pending.delete(key);reject(Error("RPC_OUTCOME_UNCERTAIN"));},requestTimeout);
      pending.set(key,{resolve,reject,timer});
      child.stdin.write(JSON.stringify({jsonrpc:"2.0",id:key,method,params})+"\n",err=>{if(err&&pending.delete(key)){clearTimeout(timer);reject(Error("TRANSPORT_LOST"));}});
    });
  }
  async function close(){
    if(!closing){closing=true;child.stdin.end();}
    let timer;
    const code=await Promise.race([exited,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),35000);})]);clearTimeout(timer);
    if(!ended){child.kill();await Promise.race([exited,new Promise(resolve=>setTimeout(resolve,3000))]);}
    lines.close();return ended&&exitCode===0&&code===0;
  }
  try{
    const info=await request("initialize",{protocolVersion:"2025-06-18",capabilities:{},clientInfo:{name:"Webactueel BrowserEngine",version:"0.2.0"}});
    check(info?.serverInfo?.name==="browse"&&info.serverInfo.version===BROWSE_VERSION&&info.protocolVersion==="2025-06-18","BROWSE_VERSION_REVIEW_REQUIRED");
    child.stdin.write(JSON.stringify({jsonrpc:"2.0",method:"notifications/initialized"})+"\n");
    const listed=await request("tools/list",{});check(Array.isArray(listed?.tools),"MCP_TOOL_LIST_REQUIRED");
    const schema=new Map(listed.tools.map(t=>[t.name,t.inputSchema?.properties||{}]));
    check(requiredTools.every(t=>schema.has(t)),"MCP_CONTRACT_CHANGED");
    check(["id","browser","allowedOrigins"].every(k=>Object.hasOwn(schema.get("session_new"),k))&&["session","code","timeoutMs"].every(k=>Object.hasOwn(schema.get("execute"),k))&&Object.hasOwn(schema.get("session_delete"),"id"),"MCP_SCHEMA_CHANGED");
    const call=async(name,args={})=>{
      check(requiredTools.includes(name),"TOOL_NOT_ALLOWED");
      const r=await request("tools/call",{name,arguments:args});
      check(r?.isError!==true&&r?.structuredContent&&typeof r.structuredContent==="object","MCP_EFFECT_UNVERIFIED");
      return r.structuredContent;
    };
    return {call,close};
  }catch(e){await close();throw e;}
}
