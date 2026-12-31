/**
 * Network failures that count as blockers: same-origin API/app
 * responses at 400+ and failed requests, minus aborts (navigation /
 * HMR churn) and the signed-out session probe.
 */
export function isSmokeBlockerResponse(url: string, status: number, origin: string): boolean {
  if (status < 400) return false;
  if (!url.startsWith(origin)) return false;
  // Auth attempt outcomes are judged by the sign-in verdict itself;
  // counting their 4xx again would triple-report one blocker.
  if (url.includes('/api/auth/')) return false;
  if (url.endsWith('/favicon.ico')) return false;
  return true;
}
