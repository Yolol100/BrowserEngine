import {readFileSync} from 'node:fs';
export const VERSION=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8')).version;
export const CHECKS=Object.freeze(['file_write_read_delete','playwright','browser_launch','context_setup','navigation','form','session_isolation','network_block','screenshot','cleanup']);
export function preflight({env = process.env, uid = process.getuid?.(), platform = process.platform} = {}) {
  if (env.CODESPACES !== 'true') return 'NOT_CODESPACES';
  if (env.CANARY_BUDGET_CONFIRMED !== 'yes') return 'BUDGET_NOT_CONFIRMED';
  if (platform !== 'linux' || !Number.isInteger(uid) || uid <= 0) return 'NON_ROOT_LINUX_REQUIRED';
  return 'PASS';
}
export const ENGINES=Object.freeze(['firefox','chromium','webkit']);
export function selectEngine(args){return args.length===1&&ENGINES.includes(args[0])?args[0]:null;}
export function launchOptions(engine) {
  if(!ENGINES.includes(engine))throw new Error('INVALID_ENGINE');
  const options={headless:true,timeout:15000};
  if(engine==='chromium')options.chromiumSandbox=true;
  return options;
}
export function namespaceGate(probe){
  return probe==='PASS'?'PASS':'USER_NAMESPACE_UNAVAILABLE';
}
export function sandboxOverrides(env=process.env){
  return Object.keys(env).filter(key=>/^(MOZ_DISABLE_.*SANDBOX|MOZ_SANDBOX_DISABLE.*|WEBKIT_DISABLE_.*SANDBOX.*|WEBKIT_FORCE_SANDBOX|PLAYWRIGHT_FIREFOX_POLICIES_JSON|PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD|LD_PRELOAD)$/i.test(key));
}
export function functionalPass(checks){return CHECKS.every(key=>checks[key]==='PASS');}
