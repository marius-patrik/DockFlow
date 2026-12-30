import { readActiveRepoRecord } from './read-active-repo-record';
import { resolveRepoRoot } from './resolve-repo-root';
import { WORKSPACE_ROOT } from './workspace-path';

/** Absolute root Files/Git/Terminal operate on for this account. */
export async function activeRepoRoot(userId: string): Promise<string> {
  const { active } = await readActiveRepoRecord(userId);
  return (await resolveRepoRoot(active.id)) ?? WORKSPACE_ROOT;
}
