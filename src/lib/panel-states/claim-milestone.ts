/** Milestone once (UX §3): celebratory moments fire once, then stay quiet. */
export interface MilestoneStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

const KEY = 'dockflow:milestones';

export function claimMilestone(id: string, storage?: MilestoneStorage): boolean {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!store) return false;
  let seen: string[] = [];
  try {
    const parsed: unknown = JSON.parse(store.getItem(KEY) ?? '[]');
    if (Array.isArray(parsed)) seen = parsed.filter((v): v is string => typeof v === 'string');
  } catch {
    seen = [];
  }
  if (seen.includes(id)) return false;
  try {
    store.setItem(KEY, JSON.stringify([...seen, id].slice(-50)));
  } catch {
    return false;
  }
  return true;
}
