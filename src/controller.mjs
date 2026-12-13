import { TaskLease } from "./lease.mjs";
import { defaultFixturePlan,parseFixturePlan } from "./interaction-plan.mjs";
import {assertPresenceGeometry} from "./presence-frame.mjs";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
export const BROWSE_PIN=Object.freeze(JSON.parse(readFileSync(new URL("../upstream.lock.json",import.meta.url),"utf8")).engine);
export const BROWSE_VERSION=BROWSE_PIN.runtimeVersion;
export const FIXTURE_TEXT="Webactueel synthetic QA";
export const requiredTools=Object.freeze(["status","tabs","snapshot","hover","fill","click","scroll","eval"]);
const lease=new TaskLease();
const check=(ok,code)=>{if(!ok)throw Error(code);};
const one=(xs,code)=>{check(Array.isArray(xs)&&xs.length===1,code);return xs[0];};
export const newSessionId=()=>"wa-"+randomBytes(12).toString("hex");
export function parsePublicTask(task){
 check(task&&Object.getPrototypeOf(task)===Object.prototype&&Object.keys(task).sort().join(",")==="marker,mode,title,url","INVALID_PUBLIC_TASK");
 check(task.mode==="public-read"&&typeof task.url==="string"&&task.url.length<=2048&&typeof task.title==="string"&&task.title.trim().length>0&&task.title.length<=300&&typeof task.marker==="string"&&task.marker.trim().length>0&&task.marker.length<=300,"INVALID_PUBLIC_TASK");
 let u;try{u=new URL(task.url);}catch{throw Error("PUBLIC_HTTPS_REQUIRED");}
 check(u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(u.hostname)&&!/\.(?:local|localhost|internal|lan|home|test|invalid|example|onion|arpa)$/.test(u.hostname),"PUBLIC_HTTPS_REQUIRED");
 return Object.freeze({mode:"public-read",url:u.href,title:task.title,marker:task.marker});
}
export function taskSpec({url,title,browserId,sessionId,buildId,relayPort,relayInstance,relayPid,request,plan,allowHandoff=false,fixtureKeepVisible=false}){
 const publicTask=request===undefined?null:parsePublicTask(request);
 check(!(publicTask&&(plan!==undefined||fixtureKeepVisible))&&typeof fixtureKeepVisible==="boolean","PUBLIC_TASK_INTERACTION_REFUSED");
 const fixturePlan=publicTask?null:plan===undefined?defaultFixturePlan:parseFixturePlan(plan,{allowHandoff}).actions;
 const u=new URL(publicTask?publicTask.url:url);
 check(/^wa-[a-f0-9]{24}$/.test(sessionId),"FIXTURE_IDENTITY");
 if(!publicTask){
  check(u.protocol==="http:"&&u.hostname==="127.0.0.1"&&u.port&&!u.username&&!u.password&&!u.search&&!u.hash,"FIXTURE_ONLY");
  check(u.pathname==="/qa/"+sessionId&&title==="WA Browse QA "+sessionId,"FIXTURE_IDENTITY");
 }
 check(typeof browserId==="string"&&/^[A-Za-z0-9._-]{1,128}$/.test(browserId),"BROWSER_ID_REQUIRED");
 check(buildId===BROWSE_PIN.buildId,"REVIEWED_BUILD_REQUIRED");
 check(Number.isInteger(relayPort)&&relayPort>=1024&&relayPort<=65535&&String(relayPort)!==u.port&&typeof relayInstance==="string"&&relayInstance.length>0&&Number.isSafeInteger(relayPid)&&relayPid>0,"RELAY_IDENTITY_REQUIRED");
 return Object.freeze({url:u.href,origin:u.origin,title:publicTask?publicTask.title:title,browserId,sessionId,group:"WA QA "+sessionId,buildId,relayPort,relayInstance,relayPid,publicTask,fixturePlan,fixtureKeepVisible});
}
const proofExpression='({url:location.href,title:document.title,doc:performance.timeOrigin,marker:document.querySelector("#wa-marker")?.textContent,moves:Number(document.body.dataset.moves||NaN),clicks:Number(document.body.dataset.clicks||NaN),wheels:Number(document.body.dataset.wheels||NaN),input:document.querySelector("#field")?.value,result:document.querySelector("#result")?.textContent,scroll:document.scrollingElement?.scrollTop,visible:document.visibilityState==="visible",focused:document.hasFocus(),width:innerWidth,height:innerHeight,clientWidth:document.documentElement.clientWidth,clientHeight:document.documentElement.clientHeight,dpr:devicePixelRatio,pointerX:Number(document.body.dataset.pointerX??-1),pointerY:Number(document.body.dataset.pointerY??-1),buttonHit:(()=>{const b=document.querySelector("#go");if(!b)return false;const r=b.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b})(),downs:Number(document.body.dataset.downs||NaN),ups:Number(document.body.dataset.ups||NaN),rawClicks:Number(document.body.dataset.rawClicks||NaN)})';
const publicProofExpression='({url:location.href,title:document.title,doc:performance.timeOrigin})';
const publicTextExpression='({url:location.href,title:document.title,doc:performance.timeOrigin,ready:document.readyState,text:(document.body?.innerText??"").slice(0,12000)})';
const physicalClickKeys=Object.freeze(["downs","ups","rawClicks"]);
const stableFormKeys=Object.freeze(["clicks","input","result",...physicalClickKeys]);
const unchanged=(before,after,keys)=>keys.every(k=>before[k]===after[k]);
function proof(p,s,doc){
 if(s.publicTask){check(p&&p.url===s.url&&p.title===s.title&&Number.isFinite(p.doc)&&(doc===undefined||p.doc===doc),"DOCUMENT_CHANGED");return p;}
 check(p&&p.url===s.url&&p.title===s.title&&p.marker===s.sessionId&&Number.isFinite(p.doc)&&(doc===undefined||p.doc===doc),"DOCUMENT_CHANGED");
 check([p.moves,p.clicks,p.wheels,...physicalClickKeys.map(k=>p[k])].every(n=>Number.isSafeInteger(n)&&n>=0)&&Number.isFinite(p.scroll)&&typeof p.input==="string"&&typeof p.result==="string","WITNESS_MISSING");return p;
}
export async function runTask({call,spec,stop=()=>false,record=()=>{},pauseGate,preview,livePreview}){
 const s=taskSpec(spec);check([preview,livePreview].every(f=>f===undefined||!s.publicTask&&s.fixtureKeepVisible&&typeof f==="function")&&!(preview&&livePreview),"FIXTURE_PREVIEW_SCOPE_REQUIRED");
 return lease.run(s.browserId,async assertLease=>{
  let dispatched=false,phase="preflight",tab,target,doc,last,content;
  const receipt={sessionId:s.sessionId,status:"BLOCKED",checks:[],cleanup:"NOT_RUN",...(s.publicTask?{mode:"public-read"}:{})};
  const guard=()=>{assertLease();check(!stop(),"STOP_ACTIVE");};
  const invoke=async(name,args={})=>{guard();const v=await call(name,args);guard();check(v&&typeof v==="object","MALFORMED_RESPONSE");return v;};
  const save=()=>record({...receipt,phase,dispatched,...(tab===undefined?{}:{tab})});
  async function status(){
   const r=await invoke("status"),b=r.extension;
   check(r.relay?.version===BROWSE_VERSION&&r.relay.endpoint==="http://127.0.0.1:"+s.relayPort&&r.relay.instanceId===s.relayInstance&&r.relay.pid===s.relayPid,"RELAY_IDENTITY_CHANGED");
   check(r.autoUpdate?.effective==="off","PINNED_UPDATE_MODE_REQUIRED");
   check(r.connected===true&&b?.connected===true&&b.protocolCompatible===true&&Array.isArray(b.browsers)&&Array.isArray(r.tabs),"QA_BROWSER_NOT_READY");
   const browser=one(b.browsers,"DEDICATED_BROWSER_REQUIRED");
   check(browser.id===s.browserId&&browser.connected===true&&!browser.unresponsive,"QA_BROWSER_NOT_READY");
   return r.tabs;
  }
  function assertTab(t,full=false,creating=false){
   check(t&&t.tab===tab&&t.id===s.sessionId&&t.group===s.group&&t.browser===s.browserId&&t.lent===false&&!t.handoff&&!t.crashed&&!t.opener&&(creating?(t.url===s.url||t.url==="about:blank"):(!t.busy&&t.url===s.url&&t.title===s.title)),"OWNED_TAB_CHANGED");
   if(full)check(Array.isArray(t.allowedOrigins)&&t.allowedOrigins.length===1&&t.allowedOrigins[0]===s.origin&&(s.publicTask?t.readOnly===true:t.readOnly===false||t.readOnly===undefined)&&!!t.keepVisible===s.fixtureKeepVisible&&t.keepOpen===true,"TAB_SCOPE_CHANGED");
   else{
    check(t.owner==="relay"&&typeof t.targetId==="string"&&t.targetId.length>0,"TAB_OWNERSHIP_NOT_PROVEN");
    if(target===undefined)target=t.targetId;else check(t.targetId===target,"TARGET_REPLACED");
   }
  }
  async function own(){
   const l=await invoke("tabs",{action:"list",group:s.group});
   assertTab(one(l.tabs,"EXACT_ONE_OWNED_GROUP_TAB"),true);
   assertTab(one(await status(),"EXACT_ONE_QA_TAB_REQUIRED"));
  }
  async function readProof(){const r=await invoke("eval",{tab,expression:s.publicTask?publicProofExpression:proofExpression,timeout:5000});return proof(r.value,s,doc);}
  async function settleScroll(count=true,reference){
   let prev=await readProof(),stable=0;const initial=reference??prev,deadline=Date.now()+5000;check(unchanged(initial,prev,stableFormKeys),"UNEXPECTED_INPUT_DURING_SCROLL_SETTLE");
   while(Date.now()<deadline){
    await new Promise(resolve=>setTimeout(resolve,300));await own();const now=await readProof();
    check(unchanged(initial,now,stableFormKeys),"UNEXPECTED_INPUT_DURING_SCROLL_SETTLE");
    stable=["scroll","moves","wheels"].every(k=>now[k]===prev[k])?stable+1:0;
    prev=now;if(stable>=3){if(count===true)receipt.scrollSettled=(receipt.scrollSettled??0)+1;else if(count===false)receipt.inputSettled=(receipt.inputSettled??0)+1;return now;}
   }
   throw Error("SCROLL_DID_NOT_SETTLE");
  }
  async function captureFrame(before,status,sink,{fieldScroll=false,scrollAction=false}={}){
   // Only a verified synthetic fill or scroll may re-sample late scrolling.
   // Other effects, document identity, user handoff and actual form input
   // remain strict. No browser input is dispatched by this retry path.
   const unchanged=p=>{const keys=["clicks","input","result","downs","ups","rawClicks",...((fieldScroll||scrollAction)?[]:["wheels"])];const changed=keys.filter(k=>p[k]!==before[k]);if(changed.length)receipt.previewDiagnostic={changed};check(!changed.length,"PREVIEW_INPUT_CHANGED");};
   let sample=before;
   for(let i=0;i<5;i++){
    await own();const shot=await invoke("screenshot",{tab,format:"png",scale:"css"});await own();const p=await readProof();unchanged(p);
    try{
     assertPresenceGeometry(sample,p,shot);
     check(sample.scroll===p.scroll&&sample.wheels===p.wheels&&sample.moves===p.moves,"PREVIEW_DOCUMENT_CHANGED");
    }catch(e){
     if(e.message!=="PREVIEW_DOCUMENT_CHANGED"||i===4)throw e;
     receipt.previewReadRetries=(receipt.previewReadRetries??0)+1;
     if((fieldScroll||scrollAction)&&sample.wheels!==p.wheels){
      const key=fieldScroll?"fieldWheelResettles":"scrollWheelResettles";receipt[key]=(receipt[key]??0)+1;
      await settleScroll(null,before);
     }else await new Promise(resolve=>setTimeout(resolve,200));
     await own();sample=await readProof();unchanged(sample);continue;
    }
    return sink({png:shot.png,width:shot.width,height:shot.height,x:p.pointerX,y:p.pointerY,status});
   }
   throw Error("PREVIEW_DOCUMENT_CHANGED");
  }
  async function step(action,fn,verify=()=>{}){
   phase=action;save();await own();const before=await readProof();let r,after;
   try{r=await fn(before);await own();after=await readProof();verify({r,before,after});}
   catch(e){if(!s.publicTask&&["click","scroll"].includes(action)){const pack=p=>p?Object.fromEntries(["visible","focused","width","height","buttonHit","moves","downs","ups","rawClicks","clicks","wheels","scroll"].filter(k=>typeof p[k]==="boolean"||Number.isFinite(p[k])).map(k=>[k,p[k]])):null;receipt.inputDiagnostic={action,before:pack(before),after:pack(after)}}throw e;}
   // Commit the independently verified action BEFORE a read-only visual effect.
   // A failed capture must never become an invitation to repeat the input.
   receipt.checks.push(action);save();
   if(action==="move"&&preview){phase="preview";save();receipt.presencePreview=await captureFrame(after,"RUN",preview);save();}
   if(livePreview&&["move","type","click"].includes(action)){if(action==="type"){phase="live_settle";save();after=await settleScroll(false,after);}phase="live_preview";save();receipt.livePresence=await captureFrame(after,"RUN",livePreview,{fieldScroll:action==="type"});save();}
   return after;
  }
  try{
   check((await status()).length===0,"EXISTING_QA_TABS");
   phase="new";dispatched=true;save();
   const t=await invoke("tabs",{action:"new",id:s.sessionId,group:s.group,url:s.url,browser:s.browserId,allowedOrigins:[s.origin],keepOpen:true,keepVisible:s.fixtureKeepVisible,...(s.publicTask?{readOnly:true}:{})});
   check(t.existed!==true&&Number.isSafeInteger(t.tab)&&t.tab>0,"NEW_TAB_UNVERIFIED");tab=t.tab;assertTab(t,true,true);await own();last=await readProof();doc=last.doc;receipt.checks.push("navigate");save();
   if(s.publicTask){
    await step("read",async()=>{
     // A bounded, fixed DOM-text read, not task-supplied JavaScript. The
     // native accessibility snapshot may omit public content in a hidden tab.
     // Poll only successful read responses while the same document is loading.
     for(let i=0;i<20;i++){
      const r=await invoke("eval",{tab,expression:publicTextExpression,timeout:5000});
      const v=proof(r.value,s,doc);
      receipt.readDiagnostic={ready:typeof v.ready==="string"?v.ready.slice(0,24):null,textLength:typeof v.text==="string"?v.text.length:null,markerFound:typeof v.text==="string"&&v.text.includes(s.publicTask.marker)};
      check(typeof v.text==="string"&&v.text.length<=12000&&["loading","interactive","complete"].includes(v.ready),"PUBLIC_TEXT_UNVERIFIED");
      if(v.ready!=="loading"&&v.text.includes(s.publicTask.marker)){content=v.text;return r;}
      if(v.ready==="complete")break;
      await new Promise(resolve=>setTimeout(resolve,150));
     }
     throw Error("PUBLIC_TEXT_UNVERIFIED");
    });
   }else{
   for(const action of s.fixturePlan){
    switch(action.action){
    case "snapshot":await step("snapshot",async()=>{const r=await invoke("snapshot",{tab,frames:false});check(typeof r.text==="string"&&r.text.includes(s.title),"SNAPSHOT_UNVERIFIED");return r;});break;
    case "move":await step("move",async()=>invoke("hover",{tab,selector:"#go",timeout:5000}),({before,after})=>{check(after.moves>before.moves&&unchanged(before,after,stableFormKeys),"MOVE_NOT_VERIFIED");});break;
    case "type":await step("type",async()=>invoke("fill",{tab,selector:"#field",value:action.value,timeout:5000}),({before,after})=>{check(after.input===action.value&&unchanged(before,after,["clicks","result"]),"TYPE_NOT_VERIFIED");});break;
    case "click":await step("click",async()=>invoke("click",{tab,selector:"#go",timeout:5000}),({before,after})=>{check(after.clicks===before.clicks+1&&after.result===before.input&&after.input===before.input&&physicalClickKeys.every(k=>after[k]===before[k]+1),"CLICK_NOT_VERIFIED");});break;
    case "scroll":{const after=await step("scroll",async()=>invoke("scroll",{tab,deltaY:action.deltaY,timeout:5000}),({before,after})=>{check(after.scroll>before.scroll&&after.wheels>before.wheels&&unchanged(before,after,stableFormKeys),"SCROLL_NOT_VERIFIED");receipt.wheelWitness=true;});if(s.fixtureKeepVisible){phase="scroll_settle";save();const settled=await settleScroll(true,after);if(livePreview)receipt.livePresence=await captureFrame(settled,"RUN",livePreview,{scrollAction:true});save();}break;}
    case "pause":await step("pause",async()=>{check(typeof pauseGate==="function","PAUSE_GATE_REQUIRED");if(livePreview)receipt.livePresence=await captureFrame(await readProof(),"PAUSED",livePreview);const p=await pauseGate(action.timeoutMs);check(p?.resumed===true,"RESUME_NOT_CONFIRMED");return p;},({before,after})=>{const changed=["moves","wheels","scroll",...stableFormKeys].filter(k=>before[k]!==after[k]);if(changed.length)receipt.pauseDiagnostic={changed};check(!changed.length,"PAUSED_DOCUMENT_CHANGED");receipt.pauseCount=(receipt.pauseCount??0)+1;});if(livePreview){receipt.livePresence=await captureFrame(await readProof(),"RUN",livePreview);save();}break;
    case "handoff":await step("handoff",async()=>{const r=await invoke("handoff",{tab,message:"Synthetic Webactueel QA: review this test tab, then click Continue.",timeoutSeconds:action.timeoutSeconds});check(r.outcome==="continued"&&r.tab===tab,"HUMAN_CONTINUE_REQUIRED");return r;},()=>{receipt.handoffCount=(receipt.handoffCount??0)+1;});break;
    default:throw Error("UNKNOWN_ACTION");
    }
   }
   }
   phase="close";save();await own();await readProof();guard();
   const closed=await invoke("tabs",{action:"close",tab});
   check(Array.isArray(closed.closed)&&closed.closed.length===1&&closed.closed[0]===tab&&!(closed.failed?.length)&&!(closed.released?.length),"CLOSE_UNCERTAIN");
   check((await status()).length===0,"TAB_STILL_REPORTED");
   const remaining=await invoke("tabs",{action:"list",group:s.group});check(Array.isArray(remaining.tabs)&&remaining.tabs.length===0,"GROUP_STILL_REPORTED");
   receipt.cleanup="RELAY_TAB_ABSENT";receipt.status=s.publicTask?"PASS_PUBLIC_READ":"PASS_RELAY_FIXTURE";phase="complete";save();
  }catch(e){
   receipt.status=dispatched?"PRESERVED_NO_REPLAY":"BLOCKED";receipt.phase=phase;
   const message=String(e?.message||"ERROR");receipt.reason=/^[A-Z0-9_:-]{1,100}$/.test(message)?message:"UNEXPECTED_FAILURE";try{save();}catch{}
  }
  return {...receipt,dispatched,...(receipt.status==="PASS_PUBLIC_READ"?{content}:{})};
 });
}

// Existing synthetic QA uses the same tab lifecycle, not a second browser controller.
export const runFixture=runTask;
