export type GitHubConnectionState = 'ok' | 'offline' | 'rate-limited' | 'error';

/** Honest GitHub panel state from connectivity, query error and quota. */
export function classifyGitHubState(input: {
  online: boolean;
  errorMessage?: string | null;
  coreRemaining?: number | null;
}): GitHubConnectionState {
  if (!input.online) return 'offline';
  const message = (input.errorMessage ?? '').toLowerCase();
  if (
    input.coreRemaining === 0 ||
    message.includes('rate limit') ||
    message.includes('rate-limit') ||
    message.includes('secondary rate') ||
    message.includes('abuse detection') ||
    message.includes('429')
  ) {
    return 'rate-limited';
  }
  if (
    message.includes('failed to fetch') ||
    message.includes('network') ||
    message.includes('offline')
  ) {
    return 'offline';
  }
  return input.errorMessage ? 'error' : 'ok';
}
