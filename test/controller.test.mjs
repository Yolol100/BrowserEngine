import test from "node:test";
import assert from "node:assert/strict";
import {runFixture,taskSpec,FIXTURE_TEXT,BROWSE_PIN,BROWSE_VERSION} from "../src/controller.mjs";
import {TaskLease} from "../src/lease.mjs";
const id="wa-0123456789abcdef01234567",url="http://127.0.0.1:12345/qa/"+id,title="WA Browse QA "+id;
const spec={sessionId:id,url,title,browserId:"qa-browser",buildId:BROWSE_PIN.buildId,relayPort:19997,relayInstance:"fixture",relayPid:1234};
function backend(fault=""){
 let opened=false,closed=false,stopped=false,calls=[],keepVisible=false;
 const p={url,title,doc:123,marker:id,moves:0,clicks:0,wheels:0,downs:0,ups:0,rawClicks:0,input:"",result:"Waiting",scroll:0};
 const tab={tab:55,id,group:"WA QA "+id,browser:spec.browserId,lent:false,busy:false,url,title,allowedOrigins:[new URL(url).origin],keepOpen:true};
 function info(){return {...tab,keepVisible,...(fault==="lent"?{lent:true}:{}),...(fault==="scope"?{allowedOrigins:["https://example.com"]}:{}),...(fault==="busy"?{busy:true}:{})};}
 const summary=()=>({...info(),owner:"relay",targetId:"t55"});
 const call=async(name,a)=>{
  calls.push({name,a});
  if(name==="status")return {connected:fault!=="offline",relay:{version:BROWSE_VERSION,endpoint:"http://127.0.0.1:19997",instanceId:fault==="restart"&&opened?"other":"fixture",pid:1234},extension:{connected:true,protocolCompatible:true,browsers:[{id:spec.browserId,connected:true},...(fault==="extra-browser"?[{id:"other",connected:true}]:[])]},tabs:opened&&!closed||fault==="collision"||fault==="linger"&&closed?[summary()]:[],autoUpdate:{effective:fault==="update"?"on":"off"}};
  if(name==="tabs"){
   if(a.action==="new"){opened=true;keepVisible=a.keepVisible;assert.deepEqual(a.allowedOrigins,[new URL(url).origin]);assert.equal(a.id,id);return {...info(),busy:true,title:"",...(fault==="existed"?{existed:true}:{})};}
   if(a.action==="list")return {tabs:opened&&!closed?[info()]:[]};
   if(a.action==="close"){assert.equal(a.tab,55);if(fault==="close")throw Error("RPC_OUTCOME_UNCERTAIN");closed=true;return {closed:[55]};}
  }
  assert.equal(a.tab,55);
  if(name==="eval")return {value:{...p}};
  if(name==="snapshot")return {text:title};
  if(name==="hover"){p.moves++;if(fault==="stop")stopped=true;return {};}
  if(name==="fill"){p.input=fault==="fill"?"":a.value;return {};}
  if(name==="click"){if(fault==="uncertain")throw Error("RPC_OUTCOME_UNCERTAIN");p.clicks+=fault==="click"?2:1;p.downs++;p.ups++;p.rawClicks++;p.result=p.input;return {};}
  if(name==="scroll"){p.scroll=fault==="scroll"?0:p.scroll+a.deltaY;p.wheels++;return {};}
  if(name==="handoff")return {tab:55,outcome:fault==="handoff"?"timeout":"continued"};
  throw Error("UNEXPECTED_TOOL");
 };
 return {calls,call,stop:()=>stopped};
}
const run=async fault=>{const b=backend(fault);return {b,out:await runFixture({spec,call:b.call,stop:b.stop})};};
test("only the exact fixture URL and pinned relay identity are accepted",()=>{assert.throws(()=>taskSpec({...spec,url:"https://example.com"}));assert.throws(()=>taskSpec({...spec,buildId:"other"}));assert.throws(()=>taskSpec({...spec,relayPid:0}));});
test("native tab lifecycle, typed actions, independent readback and exact close",async()=>{const {b,out}=await run();assert.equal(out.status,"PASS_RELAY_FIXTURE");assert.deepEqual(out.checks,["navigate","snapshot","move","type","click","scroll"]);assert.equal(out.wheelWitness,true);assert.equal(out.cleanup,"RELAY_TAB_ABSENT");assert.equal(b.calls.filter(x=>x.name==="tabs"&&x.a.action==="close").length,1);assert(!b.calls.some(x=>x.name.startsWith("session_")));});
for(const [fault,reason] of [["offline","QA_BROWSER_NOT_READY"],["extra-browser","DEDICATED_BROWSER_REQUIRED"],["collision","EXISTING_QA_TABS"],["update","PINNED_UPDATE_MODE_REQUIRED"]])test("preflight refuses "+fault,async()=>{const {b,out}=await run(fault);assert.equal(out.status,"BLOCKED");assert.equal(out.reason,reason);assert.equal(b.calls.length,1);});
for(const [fault,reason] of [["lent","OWNED_TAB_CHANGED"],["scope","TAB_SCOPE_CHANGED"],["busy","OWNED_TAB_CHANGED"],["existed","NEW_TAB_UNVERIFIED"],["restart","RELAY_IDENTITY_CHANGED"],["fill","TYPE_NOT_VERIFIED"],["click","CLICK_NOT_VERIFIED"],["scroll","SCROLL_NOT_VERIFIED"],["stop","STOP_ACTIVE"],["uncertain","RPC_OUTCOME_UNCERTAIN"]])test("uncertain action preserves tab: "+fault,async()=>{const {b,out}=await run(fault);assert.equal(out.status,"PRESERVED_NO_REPLAY");assert.equal(out.reason,reason);assert.equal(b.calls.filter(x=>x.name==="tabs"&&x.a.action==="close").length,0);});
for(const [fault,reason] of [["linger","TAB_STILL_REPORTED"],["close","RPC_OUTCOME_UNCERTAIN"]])test("uncertain close no replay: "+fault,async()=>{const {b,out}=await run(fault);assert.equal(out.status,"PRESERVED_NO_REPLAY");assert.equal(out.reason,reason);assert.equal(b.calls.filter(x=>x.name==="tabs"&&x.a.action==="close").length,1);});
test("STOP prevents all calls",async()=>{const b=backend();const out=await runFixture({spec,call:b.call,stop:()=>true});assert.equal(out.status,"BLOCKED");assert.equal(b.calls.length,0);});
test("exclusive lease rejects overlap and stale generation",async()=>{const l=new TaskLease();let release,old;const first=l.run("tab",c=>{old=c;return new Promise(r=>{release=r});});await assert.rejects(l.run("tab",()=>{}),/LEASE_BUSY/);release();await first;assert.throws(old,/STALE_LEASE/);await l.run("tab",async c=>c());});

test("failed click is not counted as a verified step",async()=>{const {out}=await run("click");assert(!out.checks.includes("click"));});

test("typed plan executes repeated actions and pauses only on external confirmation",async()=>{
 const b=backend(),plan={mode:"fixture-interactive",actions:[{action:"type",value:"one"},{action:"click"},{action:"pause",timeoutMs:1000},{action:"type",value:"two"},{action:"click"},{action:"scroll",deltaY:200}]};let pauses=0;
 const r=await runFixture({spec:{...spec,plan},call:b.call,stop:b.stop,pauseGate:async ms=>{assert.equal(ms,1000);assert.equal(b.calls.filter(x=>x.name==="click").length,1);pauses++;return {resumed:true}}});
 assert.equal(r.status,"PASS_RELAY_FIXTURE");assert.equal(r.pauseCount,1);assert.equal(pauses,1);assert.deepEqual(r.checks,["navigate","type","click","pause","type","click","scroll"]);
});
test("pause refusal preserves task and prevents later input",async()=>{
 const b=backend(),plan={mode:"fixture-interactive",actions:[{action:"pause",timeoutMs:1000},{action:"click"}]};
 const r=await runFixture({spec:{...spec,plan},call:b.call,pauseGate:async()=>{throw Error("PAUSE_EXPIRED")}});
 assert.equal(r.status,"PRESERVED_NO_REPLAY");assert.equal(r.reason,"PAUSE_EXPIRED");assert(!b.calls.some(x=>x.name==="click"||x.name==="tabs"&&x.a.action==="close"));
});
test("native handoff requires explicit scope and continued result, never timeout replay",async()=>{
 const plan={mode:"fixture-interactive",actions:[{action:"handoff",timeoutSeconds:5},{action:"snapshot"}]};
 assert.throws(()=>taskSpec({...spec,plan}),/INVALID_FIXTURE_PLAN/);
 for(const fault of ["","handoff"]){const b=backend(fault);const r=await runFixture({spec:{...spec,plan,allowHandoff:true},call:b.call});assert.equal(r.status,fault?"PRESERVED_NO_REPLAY":"PASS_RELAY_FIXTURE");assert.equal(b.calls.filter(x=>x.name==="handoff").length,1);if(fault)assert(!b.calls.some(x=>x.name==="snapshot"||x.name==="tabs"&&x.a.action==="close"));else assert.equal(r.handoffCount,1)}
});

test("native keepVisible is restricted to explicit synthetic fixture scope",async()=>{
 const b=backend(),r=await runFixture({spec:{...spec,fixtureKeepVisible:true},call:b.call});
 assert.equal(r.status,"PASS_RELAY_FIXTURE");
 assert.equal(b.calls.find(x=>x.name==="tabs"&&x.a.action==="new").a.keepVisible,true);
 assert.throws(()=>taskSpec({...spec,fixtureKeepVisible:true,request:{mode:"public-read",url:"https://www.iana.org/help/example-domains",title:"Example Domains",marker:"Example Domains"}}),/PUBLIC_TASK_INTERACTION_REFUSED/);
 assert.throws(()=>taskSpec({...spec,fixtureKeepVisible:"true"}),/PUBLIC_TASK_INTERACTION_REFUSED/);
});
test("verified click is recorded before a failed live image and never replayed",async()=>{
 const b=backend(),plan={mode:"fixture-interactive",actions:[{action:"click"}]};
 let shots=0;
 const call=async(name,args)=>{if(name==="screenshot"){shots++;return {png:Buffer.alloc(40),width:1000,height:600}}const r=await b.call(name,args);if(name==="eval")Object.assign(r.value,{pointerX:100,pointerY:100,width:1000,height:600,clientWidth:1000,clientHeight:600,dpr:1});return r};
 const r=await runFixture({spec:{...spec,plan,fixtureKeepVisible:true},call,livePreview:async()=>{throw Error("PREVIEW_TEST_FAILURE")}});
 assert.equal(r.status,"PRESERVED_NO_REPLAY");assert.equal(r.phase,"live_preview");assert.deepEqual(r.checks,["navigate","click"]);assert.equal(b.calls.filter(x=>x.name==="click").length,1);assert.equal(shots,1);assert(!b.calls.some(x=>x.name==="tabs"&&x.a.action==="close"));
});
test("only read-only capture retries when geometry is temporarily different",async()=>{
 const b=backend(),plan={mode:"fixture-interactive",actions:[{action:"click"}]};let shots=0;
 const call=async(name,args)=>{if(name==="screenshot"){shots++;return {png:Buffer.alloc(40),width:shots===1?999:1000,height:600}}const r=await b.call(name,args);if(name==="eval")Object.assign(r.value,{pointerX:100,pointerY:100,width:1000,height:600,clientWidth:1000,clientHeight:600,dpr:1});return r};
 const r=await runFixture({spec:{...spec,plan,fixtureKeepVisible:true},call,livePreview:async()=>({frames:1})});
 assert.equal(r.status,"PASS_RELAY_FIXTURE");assert.equal(r.previewReadRetries,1);assert.equal(shots,2);assert.equal(b.calls.filter(x=>x.name==="click").length,1);
});
test("late wheel after synthetic fill is re-sampled without repeating input; other changes remain refused",async()=>{
 for(const scenario of ["fill-wheel","fill-click","click-wheel","scroll-wheel","scroll-click"]){
  const b=backend(),action=scenario.startsWith("scroll-")?{action:"scroll",deltaY:200}:scenario==="click-wheel"?{action:"click"}:{action:"type",value:"safe fixture"},plan={mode:"fixture-interactive",actions:[action]};let shots=0,changed=false;
  const call=async(name,args)=>{
   if(name==="screenshot"){shots++;changed=true;return {png:Buffer.alloc(40),width:1000,height:600}}
   const r=await b.call(name,args);
   if(name==="eval"){Object.assign(r.value,{pointerX:100,pointerY:100,width:1000,height:600,clientWidth:1000,clientHeight:600,dpr:1});if(changed){if(scenario.endsWith("-click"))r.value.clicks++;else r.value.wheels++}}
   return r
  };
  const r=await runFixture({spec:{...spec,plan,fixtureKeepVisible:true},call,livePreview:async()=>({frames:1})});
  assert.equal(b.calls.filter(x=>x.name===(action.action==="type"?"fill":action.action)).length,1);
  if(["fill-wheel","scroll-wheel"].includes(scenario)){assert.equal(r.status,"PASS_RELAY_FIXTURE");assert.equal(r[scenario==="fill-wheel"?"fieldWheelResettles":"scrollWheelResettles"],1);assert.equal(shots,2)}
  else{assert.equal(r.status,"PRESERVED_NO_REPLAY");assert.equal(r.reason,"PREVIEW_INPUT_CHANGED");assert.equal(shots,1)}
 }
});
test("external-practice regression: unexpected physical or form effects cannot pass",async t=>{
 for(const [scenario,action,reason] of [
  ["click-missing","click","WITNESS_MISSING"],
  ["click-double","click","CLICK_NOT_VERIFIED"],
  ["click-input","click","CLICK_NOT_VERIFIED"],
  ["type-click","type","TYPE_NOT_VERIFIED"],
  ["scroll-input","scroll","SCROLL_NOT_VERIFIED"],
  ["move-result","move","MOVE_NOT_VERIFIED"],
  ["pause-raw","pause","PAUSED_DOCUMENT_CHANGED"]
 ])await t.test(scenario,async()=>{
  const b=backend();let changed=false,pauses=0;
  const expected={click:"click",type:"fill",scroll:"scroll",move:"hover"}[action];
  const a=action==="type"?{action,value:"safe fixture"}:action==="scroll"?{action,deltaY:200}:action==="pause"?{action,timeoutMs:1000}:{action};
  const call=async(name,args)=>{
   const r=await b.call(name,args);
   if(name===expected)changed=true;
   if(name==="eval"&&changed){
    const p=r.value;
    switch(scenario){
     case "click-missing":delete p.rawClicks;break;
     case "click-double":p.rawClicks++;break;
     case "click-input":p.input="unexpected";break;
     case "type-click":p.clicks++;p.result=p.input;break;
     case "scroll-input":p.input="unexpected";break;
     case "move-result":p.result="unexpected";break;
     case "pause-raw":p.rawClicks++;break;
    }
   }
   return r;
  };
  const r=await runFixture({spec:{...spec,plan:{mode:"fixture-interactive",actions:[a,{action:"snapshot"}]}},call,pauseGate:async()=>{pauses++;changed=true;return {resumed:true}}});
  assert.equal(r.status,"PRESERVED_NO_REPLAY");assert.equal(r.reason,reason);
  assert(!r.checks.includes(action));assert(!b.calls.some(x=>x.name==="snapshot"||x.name==="tabs"&&x.a.action==="close"));
  if(expected)assert.equal(b.calls.filter(x=>x.name===expected).length,1);else assert.equal(pauses,1);
 });
});
