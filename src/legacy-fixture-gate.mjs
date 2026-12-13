// Explicit isolated synthetic Playwright fallback in the candidate entrypoint.
// Never use this route to replace an uncertain Browse action or activate R9.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {spawnSync} from "node:child_process";

const check=(v,c)=>{if(!v)throw Error(c)};
const plain=v=>v!==null&&typeof v==="object"&&Object.getPrototypeOf(v)===Object.prototype;
const keys=(v,k)=>plain(v)&&Object.keys(v).sort().join(",")===k;
export function parseLegacyFixtureTask(v){
 check(keys(v,"descriptor,effect,existingProfile,intent,mode,provider,schema")&&
  v.schema===1&&v.intent==="local-form-qa"&&v.mode==="independent"&&
  v.effect==="local-test"&&v.provider==="playwright"&&v.existingProfile===false&&
  keys(v.descriptor,"suite")&&v.descriptor.suite==="synthetic-form",
  "LEGACY_FIXED_FIXTURE_ONLY");
 // Serialize a known fixed object, never forward task-supplied flags or paths.
 return Object.freeze({schema:1,intent:"local-form-qa",mode:"independent",effect:"local-test",provider:"playwright",existingProfile:false,descriptor:Object.freeze({suite:"synthetic-form"})});
}
function run(args){
 let dir,file,attempted=false,finished=false;
 try{
  check(process.platform==="win32"&&args.length===3&&args[0]==="--scope-confirmed"&&args[1]==="--task"&&path.isAbsolute(args[2]),"LEGACY_FIXTURE_SCOPE_REQUIRED");
  const input=fs.lstatSync(args[2]);
  check(input.isFile()&&!input.isSymbolicLink()&&input.size>1&&input.size<=24000,"TASK_FILE_INVALID");
  const request=parseLegacyFixtureTask(JSON.parse(fs.readFileSync(args[2],"utf8").replace(/^\uFEFF/,"")));
  const state=path.join(os.homedir(),".webactueel-browserengine"),legacy=path.join(process.env.LOCALAPPDATA??"","BrowserControl");
  check(!fs.existsSync(path.join(state,"STOP"))&&!fs.existsSync(path.join(legacy,"STOP")),"STOP_ACTIVE");
  const runtime=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../.runtime"),st=fs.lstatSync(runtime);
  check(st.isDirectory()&&!st.isSymbolicLink(),"PRIVATE_FIXTURE_RUNTIME_REQUIRED");
  dir=fs.mkdtempSync(path.join(runtime,"legacy-entry-fixture-"));
  file=path.join(dir,"task.json");fs.writeFileSync(file,JSON.stringify(request),{flag:"wx",mode:0o600});
  const wrapper=path.join(path.dirname(fileURLToPath(import.meta.url)),"legacy-router-shared.ps1");
  // The existing shared PowerShell gate owns STOP, exclusive lease, launcher
  // pinning, receipt validation and uncertain-outcome preservation.
  attempted=true;
  const x=spawnSync("powershell.exe",["-NoProfile","-NonInteractive","-File",wrapper,"-TaskFile",file,"-ScopeConfirmed","-IsolatedQa"],{stdio:"inherit",windowsHide:true});
  finished=!x.error&&Number.isInteger(x.status);
  check(finished,"LEGACY_FIXTURE_OUTCOME_UNKNOWN");
  process.exitCode=x.status;
 }catch(e){
  const reason=/^[A-Z0-9_:-]{1,100}$/.test(String(e.message))?e.message:"LEGACY_FIXTURE_GATE_FAILED";
  console.log(JSON.stringify({status:attempted?"PRESERVED_NO_REPLAY":"BLOCKED",reason,dispatched:attempted?null:false,mayFallback:false,retryAllowed:false}));
  process.exitCode=2;
 }finally{
  // Retain the canonical input if the child outcome cannot be established.
  // Never remove shared lease, pending record or legacy audit receipts here.
  if(dir&&(!attempted||finished)){
   try{if(file&&fs.existsSync(file))fs.unlinkSync(file);fs.rmdirSync(dir)}
   catch{console.log(JSON.stringify({status:"CLEANUP_UNVERIFIED",reason:"LEGACY_ENTRY_TEMP_REMAINS",mayFallback:false,retryAllowed:false}));process.exitCode=2}
  }
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)run(process.argv.slice(2));
