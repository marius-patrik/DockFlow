import type { ZoneRefillPolicy } from './zones';

export type ZoneRefillTrigger = 'save' | 'export';

/** Whether a save/export hook refills zones first under `policy`. */
export function shouldRefillZones(
  policy: ZoneRefillPolicy,
  trigger: ZoneRefillTrigger,
  zoneCount: number,
): boolean {
  if (zoneCount === 0) return false;
  return trigger === 'save' ? policy.refillOnSave : policy.refillOnExport;
}
