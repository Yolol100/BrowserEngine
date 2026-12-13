// Explicit local synthetic QA. The simulated operator is a separate process and is not a human.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {fileURLToPath} from "node:url";
import {spawn,spawnSync} from "node:child_process";
import {randomBytes} from "node:crypto";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),".."),base=path.join(os.homedir(),".webactueel-browserengine"),pending=path.join(base,"pending.json"),lock=path.join(base,"daily-read.lock");
const file=path.join(root,".runtime","interactive-plan-"+randomBytes(8).toString("hex")+".json");
const runner=path.join(root,"src","daily-public-read.mjs");
const legacyFile=file+".legacy.json",legacyRunner=path.join(root,"src","legacy-router-gate.mjs"),sharedFile=path.join(base,"shared-browser-task.lock");
const fullPlan={mode:"fixture-interactive",actions:[{action:"snapshot"},{action:"move"},{action:"type",value:"Webactueel test 1"},{action:"click"},{action:"scroll",deltaY:300},{action:"pause",timeoutMs:20000},{action:"type",value:"Webactueel test 2"},{action:"click"},{action:"scroll",deltaY:300},{action:"pause",timeoutMs:20000},{action:"type",value:"Webactueel test 3"},{action:"click"},{action:"scroll",deltaY:250}]};
const live=process.argv[3]==="--live";const visible=process.argv[3]==="--visible"||live;const pauseOnly=process.argv[3]==="--pause-only"; const plan=pauseOnly?{mode:"fixture-interactive",actions:[{action:"snapshot"},{action:"move"},{action:"type",value:"Webactueel pause 1"},{action:"pause",timeoutMs:20000},{action:"type",value:"Webactueel pause 2"},{action:"pause",timeoutMs:20000},{action:"snapshot"}]}:fullPlan;
const check=(v,c)=>{if(!v)throw Error(c)},sleep=ms=>new Promise(r=>setTimeout(r,ms));
let child,exit,done=false,stdout="",stderr="",receipt={status:"FAIL"},sessionId,pauses=0,overlapRefused=false,ownedTaskFile=false,ownedLegacyFile=false,legacyOverlapRefused=false;
try{
 check(process.platform==="win32"&&(process.argv.length===3||process.argv.length===4&&(pauseOnly||visible))&&process.argv[2]==="--scope-confirmed","EXPLICIT_SCOPE_REQUIRED");
 check(!fs.existsSync(pending)&&!fs.existsSync(lock),"PENDING_EXISTS");
 fs.writeFileSync(file,JSON.stringify(plan),{flag:"wx"});ownedTaskFile=true;
 fs.writeFileSync(legacyFile,JSON.stringify({schema:1,intent:"normal-public-content",mode:"visible",effect:"read",provider:"native",existingProfile:true,descriptor:{start:{url:"https://www.iana.org/help/example-domains",title:"Example Domains",marker:"Example Domains"},scroll:false,maxItems:6}}),{flag:"wx"});ownedLegacyFile=true;
 child=spawn(process.execPath,[runner,"--scope-confirmed",live?"--fixture-live-task":visible?"--fixture-visible-task":"--fixture-task",file],{cwd:root,windowsHide:true,stdio:["ignore","pipe","pipe"]});
 child.stdout.on("data",b=>stdout+=b);child.stderr.on("data",b=>stderr+=b);exit=new Promise(r=>child.once("close",c=>{done=true;r(c)}));
 const seen=new Set(),deadline=Date.now()+150000;
 while(!done&&Date.now()<deadline){
  if(fs.existsSync(pending)&&fs.existsSync(lock)){
   let p,l;try{p=JSON.parse(fs.readFileSync(pending));l=JSON.parse(fs.readFileSync(lock))}catch{await sleep(100);continue}
   if(l.pid===child.pid&&p.sessionId===l.sessionId&&p.phase==="pause"){
    sessionId=p.sessionId;
    const pauseFile=path.join(base,"pause-"+sessionId+".json"),resumeFile=path.join(base,"resume-"+sessionId+".json");
    if(fs.existsSync(pauseFile)){
     let a;try{a=JSON.parse(fs.readFileSync(pauseFile))}catch{await sleep(100);continue}
     if(a.sessionId===sessionId&&typeof a.challenge==="string"&&!seen.has(a.challenge)){
      seen.add(a.challenge);const original=JSON.stringify(p);
      if(!overlapRefused){
       const b=spawnSync(process.execPath,[runner,"--scope-confirmed",live?"--fixture-live-task":visible?"--fixture-visible-task":"--fixture-task",file],{cwd:root,windowsHide:true,encoding:"utf8",timeout:6000});
       const v=JSON.parse(b.stdout.trim());
       check(b.status===2&&v.dispatched===false&&v.reason==="EXISTING_TASK_OR_STOP","OVERLAP_NOT_REFUSED");overlapRefused=true;
       const legacyResult=spawnSync(process.execPath,[legacyRunner,"--scope-confirmed","--plan-only","--task",legacyFile],{cwd:root,windowsHide:true,encoding:"utf8",timeout:6000});
       const lv=JSON.parse(legacyResult.stdout.trim());check(legacyResult.status===2&&lv.dispatched===false&&lv.reason==="SHARED_BROWSER_BUSY","CROSS_ROUTE_OVERLAP_NOT_REFUSED");legacyOverlapRefused=true;
      }
      await sleep(1400);
      check(!done&&JSON.stringify(JSON.parse(fs.readFileSync(pending)))===original&&fs.existsSync(pauseFile)&&Date.now()<a.deadline,"PAUSE_NOT_STABLE");
      fs.writeFileSync(resumeFile,JSON.stringify({sessionId,challenge:a.challenge}),{flag:"wx"});
      pauses++;
     }
    }
   }
  }
  await sleep(100);
 }
 check(done,"RUNNER_TIMEOUT");
 const code=await exit,r=JSON.parse(stdout.trim());
 receipt={...r,runnerExit:code,externalPauseCount:pauses,overlapRefused,legacyOverlapRefused,actualOperator:"synthetic QA harness"};
 check(code===0&&r.status==="PASS_DAILY_CHROME_FIXTURE"&&pauses===2&&overlapRefused&&legacyOverlapRefused&&r.pauseCount===2&&r.sharedLeaseReleased===true&&(!live||r.livePresence?.frames>=10&&r.livePresence.paused===2&&r.livePresence.resumed===2&&r.livePresence.changedPixels>=3&&r.livePresenceClosed===true),"INTERACTIVE_QA_NOT_COMPLETE");
}catch(e){receipt={...receipt,status:"FAIL",harnessReason:/^[A-Z0-9_:-]{1,100}$/.test(e.message)?e.message:"HARNESS_ERROR",pauses,overlapRefused};process.exitCode=1;
 if(child&&!done){await Promise.race([exit,sleep(35000)]);if(!done){receipt.runnerStillRunning=true;}}
 if(stdout){try{receipt.controllerResult=JSON.parse(stdout.trim())}catch{}}
}
finally{
 if(ownedTaskFile&&(!child||done)&&fs.existsSync(file))fs.unlinkSync(file);
 if(ownedLegacyFile&&(!child||done)&&fs.existsSync(legacyFile))fs.unlinkSync(legacyFile);receipt.legacyTaskFileRemoved=!fs.existsSync(legacyFile);receipt.sharedLeaseRemains=fs.existsSync(sharedFile);
 receipt.taskFileRemoved=!fs.existsSync(file);receipt.pendingExists=fs.existsSync(pending);receipt.lockExists=fs.existsSync(lock);
 receipt.pauseFilesRemain=sessionId?[path.join(base,"pause-"+sessionId+".json"),path.join(base,"resume-"+sessionId+".json")].some(x=>fs.existsSync(x)):null;
 console.log(JSON.stringify(receipt));
}
