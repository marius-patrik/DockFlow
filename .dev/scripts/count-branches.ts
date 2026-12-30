import { BRANCH_TOKENS } from './hotspot-rank';

/** Branch-token count; strings/comments are not stripped (proxy). */
export function countBranches(text: string): number {
  return text.match(BRANCH_TOKENS)?.length ?? 0;
}
