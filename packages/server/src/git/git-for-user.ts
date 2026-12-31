import type { SimpleGit } from 'simple-git';
import { activeRepoRoot } from '../active-repo-root';
import { gitInstanceForRoot } from './git-instance-for-root';

export async function gitForUser(userId: string): Promise<{ git: SimpleGit; root: string }> {
  const root = await activeRepoRoot(userId);
  return { git: gitInstanceForRoot(root), root };
}
