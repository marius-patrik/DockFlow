import { GITHUB_DOTCOM, normalizeGithubHostname } from '@dockflow/lib/github-enterprise';

/**
 * Hostname of the GitHub connection actually in use (PLAN row 58
 * sessions handoff).
 *
 * Precedence mirrors the server client exactly, in one place: a
 * linked provider (OAuth) token is always github.com; otherwise the
 * stored device-flow/PAT connection carries its own host. Resolving
 * the sessions/security-log handoff from the same single resolution
 * as the API client means the links can never point at a different
 * host than the connection that was verified — the previous
 * procedure re-resolved provider-then-stored a second time, so a
 * link/unlink landing between the two lookups flipped the handoff
 * to the other host.
 *
 * Neither connection present resolves to null (not connected), and a
 * blank stored hostname is corruption, not github.com, so it also
 * resolves to null instead of defaulting the handoff to dotcom. A
 * present stored hostname goes through the same validation as every
 * other GitHub URL, so loopback/private/junk values throw for the
 * caller to refuse.
 */
export function resolveGithubConnectionHostname(input: {
  providerConnected: boolean;
  storedHostname: string | null | undefined;
}): string | null {
  if (input.providerConnected) return GITHUB_DOTCOM;
  if (!input.storedHostname?.trim()) return null;
  return normalizeGithubHostname(input.storedHostname);
}
