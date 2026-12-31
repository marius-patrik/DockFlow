import type { FileOwners } from '@dockflow/lib/github-pr-readiness';

/** Distinct owners across a file set, in first-appearance order. */
export function distinctOwners(fileOwners: FileOwners[]): string[] {
  const seen = new Set<string>();
  const owners: string[] = [];
  for (const entry of fileOwners) {
    for (const owner of entry.owners) {
      if (!seen.has(owner)) {
        seen.add(owner);
        owners.push(owner);
      }
    }
  }
  return owners;
}
