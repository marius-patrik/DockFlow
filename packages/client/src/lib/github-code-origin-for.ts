import { GITHUB_DOTCOM } from '@dockflow/lib/github-enterprise';
import { githubWebOrigin } from './github-web-origin';

export function originFor(hostname?: string | null): string {
  try {
    return githubWebOrigin(hostname ?? GITHUB_DOTCOM);
  } catch {
    return githubWebOrigin(GITHUB_DOTCOM);
  }
}
