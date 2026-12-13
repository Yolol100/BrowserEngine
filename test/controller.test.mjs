import test from "node:test";
import assert from "node:assert/strict";
import { runFixture,taskSpec,FIXTURE_TEXT } from "../src/controller.mjs";
import { TaskLease } from "../src/lease.mjs";
const id="wa-0123456789abcdef01234567",url="http://127.0.0.1:12345/qa/"+id,title="WA Browse QA "+id;
const spec={sessionId:id,url,title,browserId:"qa-browser",buildId:"reviewed-fixture-build"};
const expected=["navigate","snapshot","move","type","click","scroll","snapshot"];
function backend(fault=""){
  let created=false,opened=false,deleted=false,step=0,stopped=false;
  const calls=[];
  let proof={doc:123.5,url,title,marker:id,moves:0,clicks:0,input:"",result:"Waiting",scroll:0};
  const session=()=>({id,browser:spec.browserId,allowedOrigins:[new URL(url).origin],pageUrl:opened?url:null,...(fault==="handoff"&&opened?{handoff:{active:true}}:{})});
  const own=()=>({id:"target-one",tabId:20,type:"page",owner:fault==="borrowed"?"user":"relay",sessionId:id,url,title});
  const other={id:"personal-unknown",tabId:100,type:"page",owner:"user",sessionId:"other",url:"about:blank",title:"Unrelated"};
  return {calls,stop:()=>stopped,call:async(name,args)=>{
    calls.push({name,args});
    if(name==="status")return {endpoint:fault==="remote"?"http://192.0.2.1:19988":"http://127.0.0.1:19988",autoUpdate:{effective:fault==="updates"?"on":"off"},version:{version:"0.4.0",buildId:fault==="build"?"other-build":spec.buildId,instanceId:fault==="restart"&&opened?"new-relay":"relay"},status:{connected:true,protocolCompatible:fault!=="incompatible",browsers:[{id:spec.browserId,connected:true}],sessions:(created&&!deleted||fault==="collision")?[session()]:[],targets:[other,...(opened&&!deleted||fault==="linger"&&deleted?[own()]:[]),...(fault==="extra"&&opened?[{...own(),id:"target-two",tabId:21}]:[])]}};
    if(name==="session_new"){assert.equal(args.id,id);assert.equal(args.browser,spec.browserId);assert.deepEqual(args.allowedOrigins,[new URL(url).origin]);created=true;return {session:session()};}
    if(name==="execute"){
      assert.equal(args.session,id);assert.equal(args.timeoutMs,20000);
      // Verify generated JS is syntactically valid; mock only the provider's structured reply.
      new Function("page","snapshot","return (async()=>{"+args.code+"})();");
      const action=expected[step++],before={...proof};
      if(action==="navigate")opened=true;
      if(action==="move")proof.moves++;
      if(action==="type")proof.input=FIXTURE_TEXT;
      if(action==="click"){proof.clicks++;proof.result=FIXTURE_TEXT;}
      if(action==="scroll")proof.scroll=400;
      if(fault==="unknown"&&action==="click")throw Error("RPC_OUTCOME_UNCERTAIN");
      if(fault==="wrongdoc"&&action==="type")proof.doc=999;
      if(fault==="badclick"&&action==="click")proof.clicks++;
      if(fault==="stop"&&action==="move")stopped=true;
      return {session:id,value:{before,proof:{...proof},verified:true}};
    }
    if(name==="session_delete"){
      assert.equal(args.id,id);if(fault==="close-timeout")throw Error("RPC_OUTCOME_UNCERTAIN");
      deleted=true;return {deleted:true,id};
    }
    throw Error("UNEXPECTED_TOOL");
  }};
}
const run=async fault=>{const b=backend(fault);const out=await runFixture({spec,call:b.call,stop:b.stop});return {out,b};};
test("exact fixture-only scope; no private page or arbitrary remote URL",()=>{assert.throws(()=>taskSpec({...spec,url:"https://example.com"}));assert.throws(()=>taskSpec({...spec,title:"wrong"}));assert.throws(()=>taskSpec({...spec,sessionId:"existing"}));});
test("successful ordered actions and exact owned-session deletion",async()=>{const {out,b}=await run();assert.equal(out.status,"PASS_FIXTURE");assert.deepEqual(out.checks,expected);assert.equal(out.cleanup,"RELAY_SESSION_AND_TARGET_ABSENT");assert.equal(b.calls.filter(x=>x.name==="session_delete").length,1);assert.equal(b.calls.length,26);assert.ok(b.calls.every(x=>!["session_list","session_adopt","tabs_cleanup","settings"].includes(x.name)));});
for(const [fault,reason] of [["borrowed","TARGET_OWNERSHIP_CHANGED"],["extra","SINGLE_OWNED_TARGET_REQUIRED"],["wrongdoc","DOCUMENT_CHANGED"],["badclick","CLICK_NOT_VERIFIED"],["unknown","RPC_OUTCOME_UNCERTAIN"],["restart","RELAY_RESTARTED"],["handoff","SESSION_SCOPE_CHANGED"],["stop","STOP_ACTIVE"]]){
 test("fail closed: "+fault,async()=>{const {out,b}=await run(fault);assert.equal(out.status,"PRESERVED_NO_REPLAY");assert.equal(out.reason,reason);assert.equal(b.calls.filter(x=>x.name==="session_delete").length,0);});
}
test("existing session is never reused",async()=>{const {out,b}=await run("collision");assert.equal(out.status,"BLOCKED");assert.equal(b.calls.filter(x=>x.name==="session_new").length,0);});
for(const [fault,reason] of [["linger","TARGET_STILL_REPORTED"],["close-timeout","RPC_OUTCOME_UNCERTAIN"]]){
 test("uncertain close: "+fault,async()=>{const {out,b}=await run(fault);assert.equal(out.status,"PRESERVED_NO_REPLAY");assert.equal(out.reason,reason);assert.equal(b.calls.filter(x=>x.name==="session_delete").length,1);});
}
test("STOP blocks all work before session creation",async()=>{const b=backend();const out=await runFixture({spec,call:b.call,stop:()=>true});assert.equal(out.status,"BLOCKED");assert.equal(b.calls.length,0);});
test("exclusive lease rejects overlapping operations",async()=>{const l=new TaskLease();let release;const first=l.run("tab",()=>new Promise(r=>{release=r}));await assert.rejects(l.run("tab",()=>{}),/LEASE_BUSY/);release();await first;await l.run("tab",async check=>check());});
test("released generation is stale",async()=>{const l=new TaskLease();let old;await l.run("tab",async check=>{old=check});assert.throws(old,/STALE_LEASE/);});

for(const [fault,reason] of [["build","RELAY_BUILD_CHANGED"],["updates","PINNED_UPDATE_MODE_REQUIRED"],["remote","LOCAL_RELAY_REQUIRED"],["incompatible","BROWSER_NOT_READY"]])test("preflight blocks "+fault,async()=>{const {out,b}=await run(fault);assert.equal(out.status,"BLOCKED");assert.equal(out.reason,reason);assert.equal(out.dispatched,false);assert.equal(b.calls.length,1);});
