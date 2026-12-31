import { num } from './core-engine-num';

export function autosavePlan(intervalSeconds = 60, dirty = true) {
  const interval = Math.max(5, Math.min(3600, num(intervalSeconds, 60) || 60));
  return {
    intervalSeconds: interval,
    dirty,
    action: dirty
      ? `autosave in ≤${interval}s, keep version history`
      : 'clean — no autosave needed',
    recovery: 'restore latest autosave or named version (§1)',
  };
}
