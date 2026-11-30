import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {VERSION,selectEngine,preflight,sandboxOverrides,namespaceGate} from './policy.mjs';
function read(path){try{return readFileSync(path,'utf8').trim();}catch{return null;}}
export function probeNamespaces(run=spawnSync){
  const r=run('unshare',['-Ur','true'],{encoding:'utf8',timeout:3000,stdio:['ignore','pipe','pipe']});
  return r.status===0&&!r.error?'PASS':r.error?'UNAVAILABLE':'FAIL';
}
export function diagnose(engine,{env=process.env,probe=probeNamespaces}={}){
  const base=preflight({env});
  const result={version:VERSION,engine,status:'BLOCKED',sandbox_assurance:'UNVERIFIED',production_go:false,scope:'synthetic-only'};
  if(!engine){result.reason='INVALID_ENGINE';return result;}
  if(base!=='PASS'){result.reason=base;return result;}
  if(sandboxOverrides(env).length){result.reason='UNSUPPORTED_SECURITY_OVERRIDE';return result;}
  result.user_namespace_limit=read('/proc/sys/user/max_user_namespaces');
  result.unprivileged_userns=read('/proc/sys/kernel/unprivileged_userns_clone');
  result.security_fields=(read('/proc/self/status')??'').split('\n').filter(line=>/^(Seccomp|Seccomp_filters|NoNewPrivs|CapEff):/.test(line));
  result.namespace_probe=probe();
  const gate=namespaceGate(result.namespace_probe);
  if(gate!=='PASS'){result.reason=gate;return result;}
  result.status='PREFLIGHT_PASS';
  return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const result=diagnose(selectEngine(process.argv.slice(2)));
  console.log(JSON.stringify(result));process.exitCode=result.status==='PREFLIGHT_PASS'?0:2;
}
