import {
  type GithubProjectsError,
  RECONNECT,
  type UpstreamErrorShape,
} from './github-projects-errors';

export function classifyGithubProjectsError(error: unknown): GithubProjectsError {
  const shape = (error ?? {}) as UpstreamErrorShape;
  const entries = shape.errors ?? shape.response?.data?.errors ?? [];
  const entryTypes = entries.map((entry) => entry.type ?? '');
  const rawMessage =
    entries.find((entry) => entry.message)?.message ??
    shape.response?.data?.message ??
    shape.message ??
    'GitHub API request failed';
  const status = shape.status ?? shape.response?.status;
  const headers = shape.response?.headers ?? {};

  if (shape.code === 'PRECONDITION_FAILED') {
    return { kind: 'not-connected', message: rawMessage };
  }
  if (
    entryTypes.includes('INSUFFICIENT_SCOPES') ||
    /required scopes|read:project/i.test(rawMessage)
  ) {
    return {
      kind: 'insufficient-scope',
      message: `This GitHub connection was granted before Projects access (the project scope) was requested, so GitHub refuses to list projects. ${RECONNECT}`,
    };
  }
  if (status === 401 || /bad credentials/i.test(rawMessage)) {
    return {
      kind: 'unauthorized',
      message: `GitHub rejected the stored token (expired or revoked). ${RECONNECT}`,
    };
  }
  if (
    status === 429 ||
    (status === 403 && headers['x-ratelimit-remaining'] === '0') ||
    /rate limit/i.test(rawMessage)
  ) {
    const reset = headers['x-ratelimit-reset'];
    return {
      kind: 'rate-limited',
      message: `GitHub rate limit reached${reset ? `, resets ${new Date(Number(reset) * 1000).toLocaleTimeString()}` : ''}. Projects will load again after that.`,
    };
  }
  if (status === 404 || entryTypes.includes('NOT_FOUND')) {
    return {
      kind: 'not-found',
      message: 'That owner or repository was not found on GitHub, or the connection cannot see it.',
    };
  }
  return {
    kind: 'upstream',
    message: `GitHub could not list projects${status ? ` (HTTP ${status})` : ''}: ${rawMessage.slice(0, 300)}`,
  };
}
