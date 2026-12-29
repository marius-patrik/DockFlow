/**
 * Graceful degradation for the githubProjects list query.
 *
 * ProjectV2 GraphQL needs the `read:project`/`project` OAuth scope,
 * which connections made before that scope was requested do not have:
 * GitHub answers with an INSUFFICIENT_SCOPES GraphQL error. Routing
 * that (or an expired token, a rate limit, a missing repo) through
 * runGithub turned every expected upstream/auth failure into
 * BAD_GATEWAY, so the panel showed a bare 502 and react-query's retry
 * fired the same doomed request again. The list query instead returns
 * an empty list plus an honest, classified error the client renders,
 * and repeat failures are served from a short negative cache instead
 * of hammering GitHub.
 */

export type GithubProjectsErrorKind =
  | 'not-connected'
  | 'insufficient-scope'
  | 'unauthorized'
  | 'rate-limited'
  | 'not-found'
  | 'upstream';

export interface GithubProjectsError {
  kind: GithubProjectsErrorKind;
  message: string;
}

export interface GithubProjectsResult<Project> {
  totalCount: number;
  projects: Project[];
  error: GithubProjectsError | null;
}

interface GraphqlErrorEntry {
  type?: string;
  message?: string;
}

interface UpstreamErrorShape {
  code?: string;
  status?: number;
  message?: string;
  errors?: GraphqlErrorEntry[];
  response?: {
    status?: number;
    headers?: Record<string, string>;
    data?: { message?: string; errors?: GraphqlErrorEntry[] };
  };
}

const RECONNECT =
  'Reconnect GitHub (Connect GitHub in the GitHub panel, or re-link it from the account menu) to grant it.';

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

export function degradedGithubProjectsResult<Project>(
  error: unknown,
): GithubProjectsResult<Project> {
  return { totalCount: 0, projects: [], error: classifyGithubProjectsError(error) };
}

/**
 * Short negative cache for failures that cost an upstream request.
 * not-connected (local DB lookup) and not-found (user is fixing the
 * owner/repo input) are never cached, so reconnecting or correcting
 * the input takes effect on the next attempt, not after a TTL.
 */
const CACHEABLE: ReadonlySet<GithubProjectsErrorKind> = new Set([
  'insufficient-scope',
  'unauthorized',
  'rate-limited',
  'upstream',
]);

export class GithubProjectsFailureCache<Project> {
  private entries = new Map<string, { at: number; result: GithubProjectsResult<Project> }>();

  constructor(private ttlMs = 30_000) {}

  get(key: string, now = Date.now()): GithubProjectsResult<Project> | null {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (now - entry.at >= this.ttlMs) {
      this.entries.delete(key);
      return null;
    }
    return entry.result;
  }

  set(key: string, result: GithubProjectsResult<Project>, now = Date.now()): void {
    if (!result.error || !CACHEABLE.has(result.error.kind)) return;
    if (this.entries.size > 200) this.entries.clear();
    this.entries.set(key, { at: now, result });
  }

  clear(key: string): void {
    this.entries.delete(key);
  }
}
