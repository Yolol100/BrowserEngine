import {readFileSync} from 'node:fs';
export const VERSION=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8')).version;
export const CHECKS=Object.freeze(['file_write_read_delete','playwright','browser_launch','context_setup','navigation','form','session_isolation','network_block','screenshot','cleanup']);
export function preflight({env = process.env, uid = process.getuid?.(), platform = process.platform} = {}) {
  if (env.CODESPACES !== 'true') return 'NOT_CODESPACES';
  if (env.CANARY_BUDGET_CONFIRMED !== 'yes') return 'BUDGET_NOT_CONFIRMED';
  if (platform !== 'linux' || !Number.isInteger(uid) || uid <= 0) return 'NON_ROOT_LINUX_REQUIRED';
  return 'PASS';
}
export function launchOptions() {
  return { headless: true, chromiumSandbox: true, timeout: 15000 };
}
export function functionalPass(checks){return CHECKS.every(key=>checks[key]==='PASS');}
