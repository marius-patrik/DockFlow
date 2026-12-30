import { githubWebOrigin } from './github-web-origin';

/** Signed-in sessions page; GitHub exposes no user-token API for it. */
export function githubSessionsUrl(hostname: string): string {
  return `${githubWebOrigin(hostname)}/settings/sessions`;
}
