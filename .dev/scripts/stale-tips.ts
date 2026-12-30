import type { BranchInfo } from './branch-hygiene-classify';

/** Tips with no commit for `staleHours`: forgotten-work alarm. */
export function staleTips(
  branches: BranchInfo[],
  tips: string[],
  nowUnix: number,
  staleHours = 24,
): string[] {
  const byName = new Map(branches.map((b) => [b.name, b]));
  return tips.filter(
    (name) => nowUnix - (byName.get(name)?.committerUnix ?? nowUnix) > staleHours * 3600,
  );
}
