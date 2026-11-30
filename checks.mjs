import {mkdtemp,writeFile,readFile,unlink,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes,timingSafeEqual} from 'node:crypto';
export async function fileCheck(){
 const dir=await mkdtemp(join(tmpdir(),'be-canary-'));
 try {const f=join(dir,'canary.txt'); const bytes=randomBytes(32); await writeFile(f,bytes,{flag:'wx',mode:0o600}); const same=(await readFile(f)).equals(bytes); await unlink(f); let removed=false; try{await stat(f)}catch(e){if(e.code!=='ENOENT')throw e;removed=true} return same&&removed;} finally{await rm(dir,{recursive:true,force:true});}
}
export function authorized(header,secret){if(typeof secret!=='string'||secret.length<32||typeof header!=='string'||header.length>512)return false; const a=Buffer.from(header),b=Buffer.from('Bearer '+secret);return a.length===b.length&&timingSafeEqual(a,b);}
export function fixtureAllowed(url){return url==='https://browserengine.invalid/'||url==='https://browserengine.invalid/form';}
export const fixture='<!doctype html><html lang="en"><meta charset="utf-8"><title>BrowserEngine canary</title><h1>BrowserEngine canary</h1><form><label for="name">Name</label><input id="name"><button>Test</button></form><output id="result"></output><script>document.querySelector("form").addEventListener("submit",e=>{e.preventDefault();document.querySelector("output").textContent=document.querySelector("input").value;localStorage.setItem("canary","yes")})</script></html>';
