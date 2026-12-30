import { type Board, netName } from './board';
import { normalizeZoneSettings } from './normalize-zone-settings';
import { polygonArea } from './polygon-area';
import { ringArea } from './ring-area';
import { zoneLayers } from './zone-layers';
import type { ZoneManagerEntry } from './zones';

/** Zone manager list, highest priority first. */
export function zoneManager(board: Board): ZoneManagerEntry[] {
  return [...board.zones]
    .sort((a, b) => b.priority - a.priority)
    .map((zone) => {
      const settings = normalizeZoneSettings(zone);
      return {
        uuid: zone.uuid,
        name: zone.name ?? '',
        net: netName(board, zone.netId),
        netId: zone.netId,
        layers: zoneLayers(zone),
        priority: zone.priority,
        fillMode: settings.fillMode,
        padConnection: settings.padConnection,
        keepout: settings.keepout,
        outlineAreaMm2: polygonArea(zone.polygon),
        filledAreaMm2: (zone.filledPolygons ?? []).reduce(
          (sum, filled) => sum + ringArea(filled.polygon),
          0,
        ),
        filled: (zone.filledPolygons?.length ?? 0) > 0,
      };
    });
}
