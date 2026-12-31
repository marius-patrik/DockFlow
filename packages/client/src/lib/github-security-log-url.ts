import { githubWebOrigin } from './github-web-origin';

/** Account security log page; likewise web-only, no user-token API. */
export function githubSecurityLogUrl(hostname: string): string {
  return `${githubWebOrigin(hostname)}/settings/security-log`;
}
