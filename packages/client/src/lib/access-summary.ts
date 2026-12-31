import { ACCESS_MODULES, type AccessStatus } from './video-access';

export function accessSummary(): Record<AccessStatus, number> {
  const counts: Record<AccessStatus, number> = { ready: 0, partial: 0, host: 0, 'status-only': 0 };
  for (const m of ACCESS_MODULES) counts[m.status] += 1;
  return counts;
}
