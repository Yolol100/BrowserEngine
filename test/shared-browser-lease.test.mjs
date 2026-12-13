import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";import os from "node:os";import path from "node:path";
import {claimSharedLease,readSharedLease,releaseSharedLease,claimRecoveryLease} from "../src/shared-browser-lease.mjs";
import {replaceOwnedRecord} from "../src/owned-record.mjs";
const id="wa-0123456789abcdef01234567",other="wa-abcdef0123456789abcdef01";
function tmp(fn){return ()=>{const p=fs.mkdtempSync(path.join(os.tmpdir(),"wa-shared-"));try{fn(p)}finally{fs.rmSync(p,{recursive:true,force:true})}}}
test("atomic shared lease excludes other engine and stale owner cannot release",tmp(p=>{
 const a=claimSharedLease(p,"browse",id);assert.throws(()=>claimSharedLease(p,"legacy",other),/SHARED_BROWSER_BUSY/);
 assert.throws(()=>releaseSharedLease(p,{...a,nonce:"1".repeat(32)}),/SHARED_LEASE_CHANGED/);assert.deepEqual(readSharedLease(p),a);
 releaseSharedLease(p,a);const b=claimSharedLease(p,"legacy",other);assert.throws(()=>claimSharedLease(p,"browse",id),/SHARED_BROWSER_BUSY/);releaseSharedLease(p,b);assert.equal(readSharedLease(p),null);
}));
test("uncertain recovery keeps original lease and serializes recovery",tmp(p=>{
 const a=claimSharedLease(p,"browse",id),end=claimRecoveryLease(p,id);assert.throws(()=>claimRecoveryLease(p,id),/SHARED_RECOVERY_BUSY/);assert.throws(()=>claimSharedLease(p,"legacy",other),/SHARED_BROWSER_BUSY/);end();assert.deepEqual(readSharedLease(p),a);releaseSharedLease(p,a);
}));
test("metadata replacement retries only transient local rename",tmp(p=>{
 const f=path.join(p,"pending.json");fs.writeFileSync(f,JSON.stringify({sessionId:id}));let attempts=0,waits=0;
 const io={...fs,renameSync(a,b){if(++attempts<3)throw Object.assign(Error("busy"),{code:"EPERM"});fs.renameSync(a,b)}};
 replaceOwnedRecord(f,{sessionId:id,phase:"verified"},id,{io,wait:()=>waits++});
 assert.equal(attempts,3);assert.equal(waits,2);assert.deepEqual(JSON.parse(fs.readFileSync(f)),{sessionId:id,phase:"verified"});assert.deepEqual(fs.readdirSync(p),["pending.json"]);
}));
test("metadata replacement refuses owner change during retry",tmp(p=>{
 const f=path.join(p,"pending.json");fs.writeFileSync(f,JSON.stringify({sessionId:id}));const io={...fs,renameSync(){throw Object.assign(Error("busy"),{code:"EBUSY"})}};
 assert.throws(()=>replaceOwnedRecord(f,{sessionId:id,phase:"verified"},id,{io,wait:()=>fs.writeFileSync(f,JSON.stringify({sessionId:other}))}),/PENDING_RECORD_CHANGED/);
 assert.equal(JSON.parse(fs.readFileSync(f)).sessionId,other);assert.deepEqual(fs.readdirSync(p),["pending.json"]);
}));
