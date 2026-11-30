import {mkdtemp,writeFile,readFile,unlink,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
export const FIXTURE_URL='https://browserengine.invalid/';
export const BLOCKED_URL='https://blocked.invalid/';
export async function fileCheck(){
 const dir=await mkdtemp(join(tmpdir(),'be-canary-'));
 try {const f=join(dir,'canary.txt'); const bytes=randomBytes(32); await writeFile(f,bytes,{flag:'wx',mode:0o600}); const same=(await readFile(f)).equals(bytes); await unlink(f); let removed=false; try{await stat(f)}catch(e){if(e.code!=='ENOENT')throw e;removed=true} return same&&removed;} finally{await rm(dir,{recursive:true,force:true});}
}
export function fixtureAllowed(url){return url===FIXTURE_URL;}
export function blockVerified(navigationFailed,aborted){return navigationFailed===true&&aborted===true;}
export const fixture='<!doctype html><html lang="en"><meta charset="utf-8"><title>BrowserEngine canary</title><h1>BrowserEngine canary</h1><form><label for="name">Name</label><input id="name"><button>Test</button></form><output id="result"></output><script>document.querySelector("form").addEventListener("submit",e=>{e.preventDefault();document.querySelector("output").textContent=document.querySelector("input").value;localStorage.setItem("canary","yes")})</script></html>';
