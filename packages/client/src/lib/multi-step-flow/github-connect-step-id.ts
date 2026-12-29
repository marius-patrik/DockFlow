/**
 * Which step of the GitHub connect flow a server state is on
 * (UX §18): choose the host, enter the one-time device code, then
 * the connected summary. Expired/error states return to the host
 * step with the entered hostname kept, so Back and retry lose
 * nothing the person typed.
 */
export type GithubConnectStepId = 'host' | 'code' | 'connected';

export function githubConnectStepId(state: string): GithubConnectStepId {
  if (state === 'connected') return 'connected';
  if (state === 'pending' || state === 'starting') return 'code';
  return 'host';
}
