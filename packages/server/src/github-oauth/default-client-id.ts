/**
 * Repo-default public client_id of the Dockflow GitHub OAuth app
 * registered on github.com with device flow enabled. A client_id is
 * a public identifier for the device flow (no client secret exists
 * or is needed), so it ships in the repo and every install gets the
 * OAuth-app GitHub sign-in option configured out of the box.
 *
 * Hosts override it with `DOCKFLOW_GITHUB_OAUTH_CLIENT_ID` (or
 * `GITHUB_CLIENT_ID`); `DOCKFLOW_GITHUB_OAUTH=off` disables the
 * option entirely. Resolution lives in `resolve-oauth-config.ts`.
 */
export const DEFAULT_GITHUB_OAUTH_CLIENT_ID = 'Ov23liwnNkW7JOtVFuHk';

/** Host the repo-default OAuth app is registered on. */
export const DEFAULT_GITHUB_OAUTH_HOSTNAME = 'github.com';
