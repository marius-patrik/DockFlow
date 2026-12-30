import { readSyncedSetting } from '@dockflow/lib/profile-sync/read-synced-setting';
import { KICAD_ZONE_REFILL_POLICY_KEY } from '@dockflow/lib/profile-sync/synced-setting-keys';
import {
  KICAD_REFILL_POLICY_MIRROR_KEY,
  parseZoneRefillPolicy,
} from './zone-refill-policy-settings';
import { normalizeRefillPolicy, type ZoneRefillPolicy } from './zones';

/** Live refill-on-save/export policy: synced account value, KiCad defaults otherwise. */
export function readZoneRefillPolicy(): ZoneRefillPolicy {
  return (
    readSyncedSetting(
      KICAD_ZONE_REFILL_POLICY_KEY,
      KICAD_REFILL_POLICY_MIRROR_KEY,
      parseZoneRefillPolicy,
    ) ?? normalizeRefillPolicy(null)
  );
}
