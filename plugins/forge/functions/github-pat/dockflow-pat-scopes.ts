/**
 * Classic scopes Dockflow needs from a personal access token: the
 * pre-scoped creation link requests exactly these, and the connect
 * scope check requires exactly these.
 */
export const DOCKFLOW_PAT_SCOPES = [
  'repo',
  'read:org',
  'gist',
  'workflow',
  'read:user',
  'user:email',
  'project',
] as const;
