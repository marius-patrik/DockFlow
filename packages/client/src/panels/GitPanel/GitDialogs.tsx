import type { RebaseAction } from '@/lib/git/build-rebase-todo';

export interface RebaseRow {
  hash: string;
  shortHash: string;
  message: string;
  action: RebaseAction;
  reword: string;
}
