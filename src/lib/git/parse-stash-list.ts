export interface StashEntry {
  index: number;
  ref: string;
  branch: string | null;
  message: string;
}

/**
 * Parse `git stash list --format=%gd%x00%gs` output. Each line is
 * `stash@{n}\0<subject>` where the subject is either
 * `WIP on <branch>: <hash> <subject>` or `On <branch>: <message>`
 * (custom stash message). Junk lines are skipped.
 */
export function parseStashList(output: string): StashEntry[] {
  const entries: StashEntry[] = [];
  for (const line of output.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const [ref, ...rest] = trimmed.split('\0');
    const match = /^stash@\{(\d+)\}$/.exec(ref ?? '');
    if (!match) continue;
    const subject = rest.join('\0').trim();
    const branchMatch = /^(?:WIP on|On) ([^:]+):\s*(.*)$/.exec(subject);
    entries.push({
      index: Number(match[1]),
      ref: ref as string,
      branch: branchMatch ? (branchMatch[1] as string) : null,
      message: branchMatch ? (branchMatch[2] as string) : subject,
    });
  }
  return entries;
}
