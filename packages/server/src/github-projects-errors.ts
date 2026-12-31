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

export interface UpstreamErrorShape {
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

export const RECONNECT =
  'Reconnect GitHub (Connect GitHub in the GitHub panel, or re-link it from the account menu) to grant it.';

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
