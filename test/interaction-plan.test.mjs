import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {parseFixturePlan} from "../src/interaction-plan.mjs";
import {createPauseGate} from "../src/pause-gate.mjs";
const plan=actions=>({mode:"fixture-interactive",actions});
test("typed fixture plan admits only bounded declared actions",()=>{
 assert.equal(parseFixturePlan(plan([{action:"type",value:"QA 2"},{action:"click"},{action:"scroll",deltaY:200},{action:"pause",timeoutMs:1000}])).actions.length,4);
 for(const x of [[{action:"eval",expression:"x"}],[{action:"click",selector:"body"}],[{action:"type",value:"\n"}],[{action:"scroll",deltaY:801}],[{action:"pause",timeoutMs:10}],[{action:"handoff",timeoutSeconds:5}],Array(25).fill({action:"click"})])assert.throws(()=>parseFixturePlan(plan(x)),/INVALID_FIXTURE_PLAN/);
 assert.equal(parseFixturePlan(plan([{action:"handoff",timeoutSeconds:5}]),{allowHandoff:true}).actions[0].action,"handoff");
});
const id="wa-0123456789abcdef01234567";
function withDir(fn){return async()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),"wa-pause-"));try{await fn(dir)}finally{fs.rmSync(dir,{recursive:true,force:true})}}}
test("pause waits for exact fresh external resume and removes own files",withDir(async dir=>{
 let time=0,waits=0;
 const pause=createPauseGate(dir,id,{now:()=>time,delay:async ms=>{time+=ms;if(++waits===3){const p=JSON.parse(fs.readFileSync(path.join(dir,"pause-"+id+".json")));fs.writeFileSync(path.join(dir,"resume-"+id+".json"),JSON.stringify({sessionId:id,challenge:p.challenge}),{flag:"wx"})}}});
 assert.deepEqual(await pause(1000),{resumed:true});assert.equal(waits,3);assert.deepEqual(fs.readdirSync(dir),[]);
}));
test("wrong resume signal refuses and preserves the foreign signal",withDir(async dir=>{
 let time=0;
 const pause=createPauseGate(dir,id,{now:()=>time,delay:async ms=>{time+=ms;fs.writeFileSync(path.join(dir,"resume-"+id+".json"),JSON.stringify({sessionId:id,challenge:"wrong"}),{flag:"wx"})}});
 await assert.rejects(pause(1000),/RESUME_INVALID/);assert.deepEqual(fs.readdirSync(dir),["resume-"+id+".json"]);
}));
test("STOP or expired pause never resumes",withDir(async dir=>{
 let time=0;
 const pause=createPauseGate(dir,id,{now:()=>time,delay:async ms=>{time+=ms}});await assert.rejects(pause(1000),/PAUSE_EXPIRED/);assert.deepEqual(fs.readdirSync(dir),[]);
 const stopped=createPauseGate(dir,id,{stop:()=>true});await assert.rejects(stopped(1000),/PAUSE_REFUSED/);
}));

test("second pause expiration after a successful pause does not reuse the first resume ownership",withDir(async dir=>{
 let time=0,signal=true;
 const pause=createPauseGate(dir,id,{now:()=>time,delay:async ms=>{time+=ms;if(signal){signal=false;const p=JSON.parse(fs.readFileSync(path.join(dir,"pause-"+id+".json")));fs.writeFileSync(path.join(dir,"resume-"+id+".json"),JSON.stringify({sessionId:id,challenge:p.challenge}),{flag:"wx"})}}});
 assert.deepEqual(await pause(1000),{resumed:true});await assert.rejects(pause(1000),/PAUSE_EXPIRED/);assert.deepEqual(fs.readdirSync(dir),[]);
}));