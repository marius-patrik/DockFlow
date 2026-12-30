import type { Zone } from './board';

export const isKeepoutZone = (zone: Zone) =>
  !!zone.keepout && Object.values(zone.keepout).some(Boolean);
