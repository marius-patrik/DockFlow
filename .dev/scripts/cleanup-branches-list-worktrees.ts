import type { Worktree } from './cleanup-branches';
import { gitLines } from './cleanup-branches-git-lines';

export async function listWorktrees(): Promise<Worktree[]> {
  const lines = await gitLines(['worktree', 'list', '--porcelain']);
  const out: Worktree[] = [];
  let current: Worktree | null = null;
  for (const line of lines) {
    if (line.startsWith('worktree ')) {
      if (current) out.push(current);
      current = { path: line.slice(9), branch: null };
    } else if (current && line.startsWith('branch ')) {
      current.branch = line.slice(7).replace(/^refs\/heads\//, '');
    }
  }
  if (current) out.push(current);
  return out;
}
