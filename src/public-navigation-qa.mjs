// Exact public-document QA in a disposable browser only. No general site action API.
import {BROWSE_VERSION,newSessionId} from "./controller.mjs";
const start={url:"https://www.iana.org/help/example-domains",title:"Example Domains",marker:"Example Domains"};
const destination={url:"https://www.iana.org/domains",title:"Domain Name Services",marker:"Domain Name Services"};
export const publicNavigationPages=Object.freeze([start.url,destination.url]);
const check=(v,c)=>{if(!v)throw Error(c)};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const proof='({url:location.href,title:document.title,doc:performance.timeOrigin,ready:document.readyState,marker:(document.body?.innerText??"").includes(document.title),scroll:document.scrollingElement?.scrollTop,maxScroll:Math.max(0,(document.scrollingElement?.scrollHeight??0)-innerHeight)})';
const linkExpression='(()=>{const links=[...document.querySelectorAll("a")].filter(a=>a.href==="https://www.iana.org/domains"&&(a.textContent??"").trim()==="Domains");return links.map(a=>{let n=a,parts=[];while(n&&n!==document.body){parts.unshift(n.tagName.toLowerCase()+":nth-child("+([...n.parentElement.children].indexOf(n)+1)+")");n=n.parentElement}return {selector:"body > "+parts.join(" > "),href:a.href,name:(a.textContent??"").trim(),safe:!a.hasAttribute("download")&&!a.hasAttribute("onclick")&&!a.closest("form")&&(!a.target||a.target==="_self"),visible:a.getClientRects().length>0}})})()';
export function verifyPublicLink(links){
 check(Array.isArray(links)&&links.length===1,"PUBLIC_LINK_AMBIGUOUS");
 const x=links[0];check(x.href===destination.url&&x.name==="Domains"&&x.safe===true&&x.visible===true&&typeof x.selector==="string"&&x.selector.length<=500&&/^body(?: > [a-z][a-z0-9-]*:nth-child\([1-9][0-9]{0,3}\))+$/u.test(x.selector)&&/ > a:nth-child\([1-9][0-9]{0,3}\)$/u.test(x.selector),"PUBLIC_LINK_SCOPE");return x.selector;
}
export async function runPublicNavigationQA({call,browserId,relay,stop=()=>false,networkGuard}){
 check(typeof networkGuard==="function"&&networkGuard(),"DISPOSABLE_READ_NETWORK_REQUIRED");
 const id=newSessionId(),group="WA QA "+id,receipt={status:"BLOCKED",checks:[],dispatched:false},origin=new URL(start.url).origin;
 let tab,target,doc,page=start,phase="preflight";
 const guard=()=>check(!stop()&&networkGuard(),"STOP_OR_NETWORK_GUARD");
 const invoke=async(name,args={})=>{guard();const r=await call(name,args);guard();return r};
 async function status(){
  const r=await invoke("status");
  check(r.connected===true&&r.extension?.protocolCompatible===true&&r.extension.browsers?.length===1&&r.extension.browsers[0].id===browserId&&r.relay?.version===BROWSE_VERSION&&r.relay?.instanceId===relay.instanceId&&r.relay?.pid===relay.pid&&r.relay?.endpoint==="http://127.0.0.1:"+relay.port&&r.autoUpdate?.effective==="off","PUBLIC_QA_RELAY_CHANGED");return r.tabs;
 }
 function verify(t,full){
  check(t?.tab===tab&&t.id===id&&t.group===group&&t.browser===browserId&&t.lent===false&&!t.handoff&&!t.crashed&&!t.opener&&!t.busy&&t.url===page.url&&t.title===page.title,"PUBLIC_QA_TAB_CHANGED");
  if(full)check(t.keepVisible===true&&t.keepOpen===true&&t.readOnly!==true&&t.allowedOrigins?.length===1&&t.allowedOrigins[0]===origin,"PUBLIC_QA_TAB_SCOPE");
  else{check(t.owner==="relay"&&typeof t.targetId==="string"&&t.targetId.length>0,"PUBLIC_QA_OWNERSHIP");if(target===undefined)target=t.targetId;else check(target===t.targetId,"PUBLIC_QA_TARGET_CHANGED")}
 }
 async function own(){const a=await invoke("tabs",{action:"list",group}),b=await status();check(a.tabs?.length===1&&b.length===1,"PUBLIC_QA_TAB_COUNT");verify(a.tabs[0],true);verify(b[0],false)}
 async function read(expectedDoc){
  await own();const {value:v}=await invoke("eval",{tab,expression:proof,timeout:5000});
  check(v?.url===page.url&&v.title===page.title&&v.marker===true&&["interactive","complete"].includes(v.ready)&&Number.isFinite(v.doc)&&Number.isFinite(v.scroll)&&Number.isFinite(v.maxScroll)&&(expectedDoc===undefined||v.doc===expectedDoc),"PUBLIC_QA_DOCUMENT");return v;
 }
 try{
  check((await status()).length===0,"PUBLIC_QA_EXISTING_TAB");
  phase="navigate";receipt.dispatched=true;
  const t=await invoke("tabs",{action:"new",id,group,url:start.url,browser:browserId,allowedOrigins:[origin],keepOpen:true,keepVisible:true});
  check(t.existed!==true&&Number.isSafeInteger(t.tab)&&t.tab>0,"PUBLIC_QA_NEW_TAB");tab=t.tab;
  const initial=await read();doc=initial.doc;receipt.checks.push("navigate","read");
  phase="link";const first=await invoke("eval",{tab,expression:linkExpression,timeout:5000}),selector=verifyPublicLink(first.value);
  await read(doc);const second=await invoke("eval",{tab,expression:linkExpression,timeout:5000});check(verifyPublicLink(second.value)===selector,"PUBLIC_LINK_CHANGED");
  const result=await invoke("click",{tab,selector,timeout:5000});check(result&&result.url===destination.url&&result.navigated===true&&!result.pending&&!result.dialog&&!result.newTabs?.length,"PUBLIC_LINK_OUTCOME_UNVERIFIED");
  page=destination;const landed=await read();check(landed.doc!==doc,"PUBLIC_LINK_DOCUMENT_UNCHANGED");doc=landed.doc;receipt.checks.push("follow-link","destination-read");
  phase="scroll";const before=await read(doc);check(before.maxScroll>before.scroll+40,"PUBLIC_SCROLL_NOT_AVAILABLE");
  await invoke("scroll",{tab,deltaY:Math.min(350,Math.floor(before.maxScroll-before.scroll)),timeout:5000});
  let after;for(let i=0;i<12;i++){after=await read(doc);if(after.scroll>before.scroll+10)break;await wait(150)}
  check(after?.scroll>before.scroll+10,"PUBLIC_SCROLL_UNVERIFIED");receipt.scrollDelta=Math.round(after.scroll-before.scroll);receipt.checks.push("scroll");
  phase="close";await read(doc);const c=await invoke("tabs",{action:"close",tab});check(c.closed?.length===1&&c.closed[0]===tab&&!c.failed?.length&&!c.released?.length,"PUBLIC_QA_CLOSE_UNCERTAIN");check((await status()).length===0,"PUBLIC_QA_TAB_REMAINS");
  const l=await invoke("tabs",{action:"list",group});check(l.tabs?.length===0,"PUBLIC_QA_GROUP_REMAINS");
  receipt.status="PASS_EXACT_PUBLIC_NAVIGATION";receipt.cleanup="RELAY_TAB_ABSENT";
 }catch(e){receipt.status=receipt.dispatched?"PRESERVED_NO_REPLAY":"BLOCKED";receipt.phase=phase;receipt.reason=/^[A-Z0-9_:-]{1,100}$/.test(e.message)?e.message:"PUBLIC_QA_UNEXPECTED_FAILURE"}
 return receipt;
}
