// Durable shared entry lease; atomic creation prevents two candidate routes entering at once.
// A crash or uncertain action leaves the lease in place. Never infer that a dead PID means a safe browser.
import fs from "node:fs";
import path from "node:path";
import {randomBytes} from "node:crypto";
const check=(ok,reason)=>{if(!ok)throw Error(reason)};
const name="shared-browser-task.lock";
const valid=r=>r&&Object.keys(r).sort().join(",")==="nonce,pid,route,sessionId"&&["browse","legacy"].includes(r.route)&&/^wa-[a-f0-9]{24}$/.test(r.sessionId)&&/^[a-f0-9]{32}$/.test(r.nonce)&&Number.isSafeInteger(r.pid)&&r.pid>0;
function target(root,file=name){
 check(path.isAbsolute(root)&&fs.lstatSync(root).isDirectory()&&!fs.lstatSync(root).isSymbolicLink(),"PRIVATE_SHARED_STATE_REQUIRED");
 return path.join(root,file);
}
export function readSharedLease(root){
 const p=target(root);
 if(!fs.existsSync(p))return null;
 const s=fs.lstatSync(p);check(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<4096,"SHARED_LEASE_UNSAFE");
 const r=JSON.parse(fs.readFileSync(p,"utf8"));check(valid(r),"SHARED_LEASE_UNSAFE");return r;
}
export function claimSharedLease(root,route,sessionId){
 const r={route,sessionId,pid:process.pid,nonce:randomBytes(16).toString("hex")};check(valid(r),"SHARED_LEASE_SCOPE");
 try{fs.writeFileSync(target(root),JSON.stringify(r),{flag:"wx",mode:0o600})}
 catch(e){if(e.code==="EEXIST")throw Error("SHARED_BROWSER_BUSY");throw e}
 return r;
}
export function releaseSharedLease(root,record){
 check(valid(record)&&JSON.stringify(readSharedLease(root))===JSON.stringify(record),"SHARED_LEASE_CHANGED");
 fs.unlinkSync(target(root));
}
export function claimRecoveryLease(root,sessionId){
 const p=target(root,"shared-browser-recovery.lock");
 try{fs.writeFileSync(p,JSON.stringify({sessionId,pid:process.pid}),{flag:"wx",mode:0o600})}
 catch(e){if(e.code==="EEXIST")throw Error("SHARED_RECOVERY_BUSY");throw e}
 return ()=>{const s=fs.lstatSync(p);check(s.isFile()&&!s.isSymbolicLink()&&s.size<1024,"RECOVERY_LOCK_CHANGED");const r=JSON.parse(fs.readFileSync(p));check(r.sessionId===sessionId&&r.pid===process.pid,"RECOVERY_LOCK_CHANGED");fs.unlinkSync(p)};
}
