import { TaskLease } from "./lease.mjs";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
export const BROWSE_VERSION = JSON.parse(readFileSync(new URL("../upstream.lock.json",import.meta.url),"utf8")).engine.version;
export const FIXTURE_TEXT = "Webactueel synthetic QA";
export const requiredTools = Object.freeze(["status","session_new","execute","session_delete"]);
const lease = new TaskLease();
const check = (ok, code) => { if (!ok) throw Error(code); };
const one = (xs, code) => { check(Array.isArray(xs) && xs.length === 1, code); return xs[0]; };
export function taskSpec({url,title,browserId,sessionId,buildId}) {
  const u = new URL(url);
  check(u.protocol === "http:" && u.hostname === "127.0.0.1" && u.port && !u.username && !u.password && !u.search && !u.hash, "FIXTURE_ONLY");
  check(/^wa-[a-f0-9]{24}$/.test(sessionId) && u.pathname === "/qa/"+sessionId && title === "WA Browse QA "+sessionId, "FIXTURE_IDENTITY");
  check(typeof browserId === "string" && /^[A-Za-z0-9._-]{1,128}$/.test(browserId), "BROWSER_ID_REQUIRED");
  check(typeof buildId==="string" && /^[A-Za-z0-9][A-Za-z0-9._:+-]{0,255}$/.test(buildId), "REVIEWED_BUILD_REQUIRED");
  return Object.freeze({url:u.href,origin:u.origin,title,browserId,sessionId,buildId});
}
const proofCode = 'async () => page.evaluate(() => ({url:location.href,title:document.title,doc:performance.timeOrigin,marker:document.querySelector("#wa-marker")?.textContent,moves:Number(document.body.dataset.moves||0),clicks:Number(document.body.dataset.clicks||0),input:document.querySelector("#field")?.value,result:document.querySelector("#result")?.textContent,scroll:document.scrollingElement?.scrollTop}))';
const checkProof = (p,s,doc) => {
  check(p && p.url===s.url && p.title===s.title && p.marker===s.sessionId && Number.isFinite(p.doc) && (doc===undefined||p.doc===doc), "DOCUMENT_CHANGED");
  check(Number.isSafeInteger(p.moves)&&p.moves>=0&&Number.isSafeInteger(p.clicks)&&p.clicks>=0&&Number.isFinite(p.scroll), "WITNESS_MISSING");
  return p;
};
function script(s, action, doc) {
  const expected=JSON.stringify({url:s.url,title:s.title,marker:s.sessionId,doc});
  const head='const expected='+expected+'; const proof='+proofCode+'; const verify=async()=>{const p=await proof();if(p.url!==expected.url||p.title!==expected.title||p.marker!==expected.marker||(expected.doc!==undefined&&p.doc!==expected.doc))throw Error("DOCUMENT_CHANGED");return p;};';
  if(action==="navigate")return head+'if(page.url()!=="about:blank")throw Error("FRESH_BLANK_REQUIRED");await page.goto(expected.url,{waitUntil:"domcontentloaded"});return {proof:await verify(),verified:true};';
  const start=head+'const before=await verify();';
  const commands={
    snapshot:'const tree=await snapshot({frames:false});if(typeof tree!=="string"||!tree.includes(expected.title))throw Error("SNAPSHOT_WITNESS");',
    move:'const box=await page.locator("#go").boundingBox();if(!box||box.width<1||box.height<1)throw Error("TARGET_NOT_VISIBLE");await page.mouse.move(box.x+box.width/2,box.y+box.height/2,{steps:8});',
    type:'await page.locator("#field").fill('+JSON.stringify(FIXTURE_TEXT)+');',
    click:'await page.locator("#go").click();',
    scroll:'await page.evaluate(()=>{document.scrollingElement.scrollTop=400;});'
  };
  check(Object.hasOwn(commands,action),"UNSUPPORTED_ACTION");
  return start+commands[action]+'return {before,proof:await verify(),verified:true};';
}
const actions = Object.freeze(["navigate","snapshot","move","type","click","scroll","snapshot"]);
const targetSession = (t,id) => t.sessionId===id||t.opencodeBrowserSessionId===id;
function targetsFor(status,id){return status.targets.filter(t=>targetSession(t,id));}
function verifyAction(action,p,b) {
  if(action==="move")check(p.moves>b.moves,"MOVE_NOT_VERIFIED");
  if(action==="type")check(p.input===FIXTURE_TEXT,"TYPE_NOT_VERIFIED");
  if(action==="click")check(p.clicks===b.clicks+1&&p.result===FIXTURE_TEXT,"CLICK_NOT_VERIFIED");
  if(action==="scroll")check(p.scroll===400&&p.scroll>b.scroll,"SCROLL_NOT_VERIFIED");
}
// R57-style effect/readback and preserve-on-uncertainty. Browse owns all actual tabs.
export async function runFixture({call, spec, stop=()=>false, record=()=>{}}) {
  const s=taskSpec(spec);
  return lease.run(s.browserId, async assertLease => {
    let instance,target,doc,dispatched=false,phase="preflight";
    const steps=[];
    const receipt={sessionId:s.sessionId,status:"BLOCKED",checks:steps,cleanup:"NOT_RUN"};
    const guard=()=>{assertLease();check(!stop(),"STOP_ACTIVE");};
    const invoke=async(name,args={})=>{guard();const value=await call(name,args);guard();check(value&&typeof value==="object","MALFORMED_RESPONSE");return value;};
    const save=()=>record({sessionId:s.sessionId,phase,dispatched,checks:steps.slice(),status:receipt.status,cleanup:receipt.cleanup});
    const status=async()=>{
      const r=await invoke("status");const v=r.version,b=r.status;
      check(v?.version===BROWSE_VERSION&&typeof v.instanceId==="string"&&v.instanceId.length>0&&!r.buildProblem,"REVIEWED_RELAY_REQUIRED");
      check(v.buildId===s.buildId,"RELAY_BUILD_CHANGED");
      check(r.autoUpdate?.effective==="off","PINNED_UPDATE_MODE_REQUIRED");
      let endpoint;try{endpoint=new URL(r.endpoint);}catch{}
      check(endpoint?.protocol==="http:"&&endpoint.hostname==="127.0.0.1"&&endpoint.port&&!endpoint.username&&!endpoint.password,"LOCAL_RELAY_REQUIRED");
      if(instance===undefined)instance=v.instanceId;
      check(v.instanceId===instance,"RELAY_RESTARTED");
      check(b?.connected===true&&b.protocolCompatible===true&&Array.isArray(b.targets)&&Array.isArray(b.browsers)&&Array.isArray(b.sessions),"BROWSER_NOT_READY");
      const connected=one(b.browsers.filter(x=>x.id===s.browserId),"EXACT_BROWSER_REQUIRED");
      check(connected.connected===true&&!connected.unresponsive,"BROWSER_NOT_READY");
      return b;
    };
    // The pinned /extension/status response contains both sessions and targets.
    // Use the same fresh inventory for both proofs, not a second session_list RPC.
    const ownSession=st=>{
      const x=one(st.sessions.filter(t=>t.id===s.sessionId),"SESSION_IDENTITY");
      check(x.browser===s.browserId&&Array.isArray(x.allowedOrigins)&&x.allowedOrigins.length===1&&x.allowedOrigins[0]===s.origin&&!x.handoff&&!x.readOnly,"SESSION_SCOPE_CHANGED");
      return x;
    };
    const ownTarget=async()=>{
      const st=await status(),session=ownSession(st);
      check(session.pageUrl===s.url,"SESSION_URL_CHANGED");
      const t=one(targetsFor(st,s.sessionId),"SINGLE_OWNED_TARGET_REQUIRED");
      check(t.type==="page"&&t.owner==="relay"&&typeof t.id==="string"&&Number.isSafeInteger(t.tabId)&&t.url===s.url&&t.title===s.title&&!t.crashed&&!t.protectedUi,"TARGET_OWNERSHIP_CHANGED");
      if(target)check(t.id===target.id&&t.tabId===target.tabId,"TARGET_REPLACED");
      else target={id:t.id,tabId:t.tabId};
      return t;
    };
    try{
      const st=await status();check(!targetsFor(st,s.sessionId).length,"EXISTING_TARGET");
      check(!st.sessions.some(x=>x.id===s.sessionId),"EXISTING_SESSION");
      phase="session_new";dispatched=true;save();
      const created=(await invoke("session_new",{id:s.sessionId,browser:s.browserId,allowedOrigins:[s.origin],keepVisible:false})).session;
      check(created?.id===s.sessionId&&created.pageUrl===null,"NEW_SESSION_UNVERIFIED");
      const freshStatus=await status(),fresh=ownSession(freshStatus);
      check(fresh.pageUrl===null&&!targetsFor(freshStatus,s.sessionId).length,"FRESH_SESSION_REQUIRED");
      for(const action of actions){
        phase=action;save();
        if(action!=="navigate")await ownTarget();
        const r=await invoke("execute",{session:s.sessionId,code:script(s,action,doc),timeoutMs:20000});
        check(r.session===s.sessionId&&!r.notice&&!r.diagnostic&&r.value?.verified===true,"EXECUTE_UNVERIFIED");
        const p=checkProof(r.value.proof,s,doc);
        if(action==="navigate")doc=p.doc;
        else verifyAction(action,p,checkProof(r.value.before,s,doc));
        await ownTarget();
        steps.push(action);save();
      }
      // No adopt, shared-tab operations, bulk cleanup, or blind close.
      phase="close";save();
      await ownTarget();guard();
      const closed=await invoke("session_delete",{id:s.sessionId});
      check(closed.id===s.sessionId&&closed.deleted===true&&!closed.stopped?.forced&&!closed.stopped?.execute&&!closed.stopped?.handoff,"CLOSE_UNCERTAIN");
      const after=await status();
      check(!after.sessions.some(x=>x.id===s.sessionId),"SESSION_STILL_PRESENT");
      check(!targetsFor(after,s.sessionId).length&&!after.targets.some(t=>t.id===target.id||t.tabId===target.tabId),"TARGET_STILL_REPORTED");
      receipt.cleanup="RELAY_SESSION_AND_TARGET_ABSENT";
      receipt.status="PASS_FIXTURE";phase="complete";save();
    }catch(e){
      // No replay and no delete after an unknown effect. Only local, bounded status is recorded.
      receipt.status=dispatched?"PRESERVED_NO_REPLAY":"BLOCKED";
      const message=String(e?.message||"ERROR");
      receipt.reason=/^[A-Z0-9_:-]{1,100}$/.test(message)?message:"UNEXPECTED_FAILURE";
      receipt.phase=phase;
      try{save();}catch{}
    }
    return {...receipt,dispatched};
  });
}
export const newSessionId=()=> "wa-"+randomBytes(12).toString("hex");
