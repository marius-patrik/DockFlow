import { githubWebOrigin } from './github-web-origin';

/** Device-flow page the user opens to enter the one-time code. */
export function githubDeviceUrl(hostname: string): string {
  return `${githubWebOrigin(hostname)}/login/device`;
}
