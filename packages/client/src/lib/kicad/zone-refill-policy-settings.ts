import { normalizeRefillPolicy, type ZoneRefillPolicy } from '@/lib/kicad/zones';

/** Account-scoped mirror key the zones section already persisted under. */
export const KICAD_REFILL_POLICY_MIRROR_KEY = 'dockflow-kicad-refill-policy';

/** Validate an unknown synced/mirrored refill policy; null when unusable. */
export function parseZoneRefillPolicy(value: unknown): ZoneRefillPolicy | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return normalizeRefillPolicy(value);
}
