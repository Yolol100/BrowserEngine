// Typed, bounded interaction plans. Only the locally generated synthetic QA page is admitted.
const fail=()=>{throw Error("INVALID_FIXTURE_PLAN")};
const exact=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).sort().join(",")===keys;
export const defaultFixturePlan=Object.freeze([
 Object.freeze({action:"snapshot"}),Object.freeze({action:"move"}),Object.freeze({action:"type",value:"Webactueel synthetic QA"}),Object.freeze({action:"click"}),Object.freeze({action:"scroll",deltaY:400})
]);
export function parseFixturePlan(input,{allowHandoff=false}={}){
 if(!exact(input,"actions,mode")||input.mode!=="fixture-interactive"||!Array.isArray(input.actions)||input.actions.length<1||input.actions.length>24)fail();
 const actions=input.actions.map(a=>{
  if(exact(a,"action")&&["snapshot","move","click"].includes(a.action))return Object.freeze({...a});
  if(exact(a,"action,value")&&a.action==="type"&&typeof a.value==="string"&&/^[A-Za-z0-9 ._-]{1,80}$/.test(a.value))return Object.freeze({...a});
  if(exact(a,"action,deltaY")&&a.action==="scroll"&&Number.isInteger(a.deltaY)&&a.deltaY>=40&&a.deltaY<=800)return Object.freeze({...a});
  if(exact(a,"action,timeoutMs")&&a.action==="pause"&&Number.isInteger(a.timeoutMs)&&a.timeoutMs>=1000&&a.timeoutMs<=60000)return Object.freeze({...a});
  if(allowHandoff&&exact(a,"action,timeoutSeconds")&&a.action==="handoff"&&Number.isInteger(a.timeoutSeconds)&&a.timeoutSeconds>=5&&a.timeoutSeconds<=60)return Object.freeze({...a});
  fail();
 });
 return Object.freeze({mode:"fixture-interactive",actions:Object.freeze(actions)});
}
