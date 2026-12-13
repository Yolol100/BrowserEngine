// Independent Windows Chrome UI witness; no page content or personal tab titles returned.
const list=v=>Array.isArray(v)?v:v==null?[]:[v];
export const groupList=v=>list(v.windows).flatMap(w=>list(w.groups));
export const tabCount=v=>list(v.windows).reduce((n,w)=>n+w.tabCount,0);
export function sameWindows(a,b){
 return a.windows.length===b.windows.length&&a.windows.every(w=>b.windows.some(x=>x.handle===w.handle&&x.processId===w.processId&&x.processStartTicks===w.processStartTicks));
}
export function originalTabs(a,b,exact=false){
 if(!sameWindows(a,b))return false;
 return a.windows.every(w=>{
  const x=b.windows.find(y=>y.handle===w.handle);
  return (!exact||w.tabCount===x.tabCount)&&x.selectedTabRuntimeId===w.selectedTabRuntimeId&&list(w.tabRuntimeIds).every(z=>list(x.tabRuntimeIds).includes(z));
 });
}
export function taskGroupWitness(before,during,id){
 const label="WA QA "+id,shown=label.length>28?label.slice(0,27)+"\u2026":label;
 const matches=groupList(during).filter(g=>[label,shown].includes(String(g.title).replace(/\u2063$/,"")));
 const delta=tabCount(during)-tabCount(before);
 // Chrome UIA can omit the child of a collapsed group from the visible TabItem
 // list. The exact physical header must independently report exactly one tab.
 const created=matches.length===1&&matches[0].tabCount===1;
 return {created,background:originalTabs(before,during),otherGroupsPreserved:groupList(during).length===groupList(before).length+1&&before.windows.every(w=>{
  const x=during.windows.find(y=>y.handle===w.handle);
  return !!x&&list(w.groups).every(old=>list(x.groups).some(z=>z.title===old.title&&z.tabCount===old.tabCount));
 }),visibleAdded:delta,tabCountConsistent:created&&(delta===0||delta===1)};
}
export function cleanupWitness(before,after){
 return {originalTabIdsRetained:originalTabs(before,after,false),existingTabsPreserved:originalTabs(before,after,true)&&before.windows.every(w=>after.windows.some(x=>x.handle===w.handle&&x.groupFingerprint===w.groupFingerprint)),groupRemoved:groupList(after).length===groupList(before).length,baselineTabs:tabCount(before),finalTabs:tabCount(after)};
}
