import type { RecentEntry } from './lifecycle-templates';

export function removeRecent(recents: RecentEntry[], index: number): RecentEntry[] {
  return recents.filter((_, i) => i !== index);
}
