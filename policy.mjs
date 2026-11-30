export function preflight({env = process.env, uid = process.getuid?.(), platform = process.platform} = {}) {
  if (env.CODESPACES !== 'true') return 'NOT_CODESPACES';
  if (env.CANARY_BUDGET_CONFIRMED !== 'yes') return 'BUDGET_NOT_CONFIRMED';
  if (platform !== 'linux' || !Number.isInteger(uid) || uid <= 0) return 'NON_ROOT_LINUX_REQUIRED';
  return 'PASS';
}
export function launchOptions() {
  return { headless: true, chromiumSandbox: true, timeout: 15000 };
}
