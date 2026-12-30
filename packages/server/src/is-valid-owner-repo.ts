import { OWNER_PATTERN, REPO_PATTERN } from './active-repo';

export function isValidOwnerRepo(owner: string, repo: string): boolean {
  return (
    OWNER_PATTERN.test(owner) &&
    REPO_PATTERN.test(repo) &&
    repo !== '.' &&
    repo !== '..' &&
    !repo.endsWith('.git')
  );
}
