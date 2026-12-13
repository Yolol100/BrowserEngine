import fs from "node:fs";
import path from "node:path";
import {randomBytes} from "node:crypto";
const check=(ok,code)=>{if(!ok)throw Error(code)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// External local resume signal: exact session and fresh challenge, never a timer-based auto-resume.
// The private directory is the same local-account boundary as the task state.
export function createPauseGate(root,sessionId,{stop=()=>false,now=Date.now,delay=sleep}={}){
 check(path.isAbsolute(root)&&/^wa-[a-f0-9]{24}$/.test(sessionId),"PAUSE_SCOPE_REQUIRED");
 const request=path.join(root,"pause-"+sessionId+".json"),resume=path.join(root,"resume-"+sessionId+".json");

 return async function pause(timeoutMs){
  let ownRequest=false,ownResume=false;
  check(Number.isInteger(timeoutMs)&&timeoutMs>=1000&&timeoutMs<=60000&&!stop(),"PAUSE_REFUSED");
  check(!fs.existsSync(request)&&!fs.existsSync(resume),"PAUSE_STATE_EXISTS");
  const challenge=randomBytes(16).toString("hex"),deadline=now()+timeoutMs;
  fs.writeFileSync(request,JSON.stringify({sessionId,challenge,deadline}),{flag:"wx",mode:0o600});ownRequest=true;
  try{
   while(now()<deadline){
    check(!stop(),"STOP_ACTIVE");
    if(fs.existsSync(resume)){
     const s=fs.lstatSync(resume);check(s.isFile()&&!s.isSymbolicLink()&&s.size>1&&s.size<=1024,"RESUME_INVALID");
     const v=JSON.parse(fs.readFileSync(resume,"utf8"));
     check(Object.keys(v).sort().join(",")==="challenge,sessionId"&&v.sessionId===sessionId&&v.challenge===challenge,"RESUME_INVALID");
     ownResume=true;check(now()<deadline&&!stop(),"RESUME_EXPIRED_OR_STOPPED");return {resumed:true};
    }
    await delay(100);
   }
   throw Error("PAUSE_EXPIRED");
  }finally{
   // Preserve unknown or mismatched signals for operator review.
   if(ownResume){const v=JSON.parse(fs.readFileSync(resume,"utf8"));check(v.sessionId===sessionId&&v.challenge===challenge,"RESUME_CHANGED");fs.unlinkSync(resume)}
   if(ownRequest){const v=JSON.parse(fs.readFileSync(request,"utf8"));check(v.sessionId===sessionId&&v.challenge===challenge,"PAUSE_CHANGED");fs.unlinkSync(request)}
  }
 };
}
