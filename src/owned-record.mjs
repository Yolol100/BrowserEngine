import fs from "node:fs";
import {randomBytes} from "node:crypto";
const check=(ok,reason)=>{if(!ok)throw Error(reason)};
// Retry only the owned local metadata replacement, never a tool or browser effect.
// Windows readers can briefly prevent atomic rename. Re-verify ownership before each attempt.
export function replaceOwnedRecord(file,record,sessionId,{io=fs,wait=ms=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms)}={}){
 const own=()=>{const st=io.lstatSync(file);check(st.isFile()&&!st.isSymbolicLink()&&st.size<65536&&JSON.parse(io.readFileSync(file,"utf8")).sessionId===sessionId,"PENDING_RECORD_CHANGED")};
 own();const tmp=file+"."+randomBytes(6).toString("hex")+".tmp";
 try{
  io.writeFileSync(tmp,JSON.stringify(record),{flag:"wx",mode:0o600});
  for(let n=0;n<8;n++){
   own();
   try{io.renameSync(tmp,file);return}
   catch(e){if(!["EACCES","EPERM","EBUSY"].includes(e.code)||n===7)throw Error("PENDING_RECORD_REPLACE_FAILED");wait(40*(n+1))}
  }
 }finally{if(io.existsSync(tmp))io.unlinkSync(tmp)}
}
