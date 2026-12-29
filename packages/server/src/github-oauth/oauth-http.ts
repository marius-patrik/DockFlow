/**
 * Minimal JSON POST seam for the GitHub OAuth device-flow
 * endpoints. Production passes an adapter over `fetchUpstream`
 * (the one upstream fetch: SSRF guard, body cap, egress proxy);
 * tests pass a fake. Only the public client_id is ever sent —
 * the device flow needs no client secret.
 */
export interface OauthHttpResponse {
  status: number;
  json: Record<string, unknown> | null;
}

export type OauthHttpPost = (
  url: string,
  params: Record<string, string>,
) => Promise<OauthHttpResponse>;
