import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {verifyLocalRelay} from "../src/relay-identity.mjs";
import {BROWSE_PIN} from "../src/controller.mjs";
const port=19997,version={pid:1234,instanceId:"local-fixture-instance"},valid={port,configuredPort:port,...version,startedAt:"2026-12-14T00:00:00Z"};
function withState(fn){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"wa-relay-identity-"));
 const dir=path.join(root,"relays",String(port)),file=path.join(dir,"relay.json");
 fs.mkdirSync(dir,{recursive:true});
 try{fs.writeFileSync(file,JSON.stringify(valid));fn(root,file);}finally{fs.rmSync(root,{recursive:true,force:true});}
}
test("exact local relay identity matches pinned port and current process",()=>withState((root)=>assert.deepEqual(verifyLocalRelay(root,port,version),{port,...version})));
for(const [key,value] of [["port",19988],["configuredPort",19988],["pid",9876],["instanceId","different-instance"],["startedAt",""]]){
 test("wrong local relay "+key+" is refused",()=>withState((root,file)=>{fs.writeFileSync(file,JSON.stringify({...valid,[key]:value}));assert.throws(()=>verifyLocalRelay(root,port,version),/LOCAL_RELAY_IDENTITY_UNVERIFIED/);}));
}
for(const [name,change] of [["missing",file=>fs.unlinkSync(file)],["invalid",file=>fs.writeFileSync(file,"not JSON")],["oversized",file=>fs.writeFileSync(file," ".repeat(4097))]]){
 test("unsafe local state: "+name,()=>withState((root,file)=>{change(file);assert.throws(()=>verifyLocalRelay(root,port,version),/LOCAL_RELAY_IDENTITY_UNVERIFIED/);}));
}
test("non-file relay record is refused",()=>withState((root,file)=>{fs.unlinkSync(file);fs.mkdirSync(file);assert.throws(()=>verifyLocalRelay(root,port,version),/LOCAL_RELAY_IDENTITY_UNVERIFIED/);}));
test("local version response requires a valid positive pid and instance",()=>withState(root=>{for(const v of [{pid:0,instanceId:"x"},{pid:123,instanceId:""},null])assert.throws(()=>verifyLocalRelay(root,port,v),/LOCAL_RELAY_IDENTITY_UNVERIFIED/);}));
for(const mode of ["invalid-config","wrong-binary"]){
 test("actual CLI refuses "+mode+" before any task claim",()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"wa-cli-input-"));
  try{
   const home=path.join(root,"home"),state=path.join(root,"qa-state-test"),exe=path.join(root,"browse.exe"),configPath=path.join(root,"config.json");
   fs.mkdirSync(home);fs.mkdirSync(state);fs.writeFileSync(exe,"Synthetic data, not an executable");
   const config={browseExecutable:exe,browserId:"qa-test",buildId:BROWSE_PIN.buildId,relayPort:port,runtimeHome:state,sha256:BROWSE_PIN.windowsArtifact.exeSha256};
   if(mode==="invalid-config")delete config.buildId;
   fs.writeFileSync(configPath,JSON.stringify(config));
   const env={...Object.fromEntries(Object.entries(process.env).filter(([k])=>["PATH","SYSTEMROOT","WINDIR","COMSPEC","PATHEXT","TEMP","TMP","TMPDIR"].includes(k.toUpperCase()))),HOME:home,USERPROFILE:home,LOCALAPPDATA:home};
   const r=spawnSync(process.execPath,[fileURLToPath(new URL("../src/fixture.mjs",import.meta.url)),"--scope-confirmed","--config",configPath],{env,encoding:"utf8",timeout:10000});
   assert.equal(r.status,2);const out=JSON.parse(r.stdout.trim());assert.equal(out.status,"BLOCKED");assert.equal(out.reason,mode==="invalid-config"?"INVALID_LOCAL_CONFIG":"BINARY_HASH_CHANGED");assert.equal(fs.existsSync(path.join(home,".webactueel-browserengine","pending.json")),false);
  }finally{fs.rmSync(root,{recursive:true,force:true});}
 });
}
