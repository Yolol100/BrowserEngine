import fs from "node:fs";
import path from "node:path";
const fail=()=>{throw Error("LOCAL_RELAY_IDENTITY_UNVERIFIED");};
// Bind the local HTTP version response to the exact private Browse state.
// Read only non-secret relay identity; do not inspect browser tokens or pairing data.
export function verifyLocalRelay(runtimeHome,port,version){
 try{
  if(!path.isAbsolute(runtimeHome)||!Number.isInteger(port)||port<1024||port>65535||!Number.isSafeInteger(version?.pid)||version.pid<1||typeof version.instanceId!=="string"||!version.instanceId)fail();
  const home=fs.realpathSync(runtimeHome);
  const parts=[home,path.join(home,"relays"),path.join(home,"relays",String(port))];
  for(const dir of parts){const st=fs.lstatSync(dir);if(!st.isDirectory()||st.isSymbolicLink())fail();}
  const file=path.join(parts[2],"relay.json"),st=fs.lstatSync(file);
  if(!st.isFile()||st.isSymbolicLink()||st.size<2||st.size>4096)fail();
  const record=JSON.parse(fs.readFileSync(file,"utf8"));
  if(record.port!==port||record.configuredPort!==port||record.pid!==version.pid||record.instanceId!==version.instanceId||typeof record.startedAt!=="string"||!record.startedAt)fail();
  return Object.freeze({port,pid:record.pid,instanceId:record.instanceId});
 }catch{fail();}
}
