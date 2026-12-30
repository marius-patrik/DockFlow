import type { BranchCommand } from './update-pr-branches';

export function parseBranchCommand(body: string): BranchCommand | null {
  const first = body.trim().split(/\s+/)[0];
  if (first === '/update-branch') return 'update';
  if (first === '/rebase') return 'rebase';
  return null;
}
