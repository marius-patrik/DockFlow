import { type Board, netName } from './board';
import { fillZoneLayer } from './fill-zone-layer';
import { keepoutViolations } from './keepout-violations';
import { normalizeZoneSettings } from './normalize-zone-settings';
import { zoneLayers } from './zone-layers';
import type { ZoneClipper, ZoneDrcMarker } from './zones';

/** Zone DRC: unfilled zones, isolated copper, starved thermals, keepouts. */
export function zoneDrc(c: ZoneClipper, board: Board): ZoneDrcMarker[] {
  const markers: ZoneDrcMarker[] = [];
  for (const zone of board.zones) {
    const settings = normalizeZoneSettings(zone);
    if (!settings.fillEnabled || settings.keepout.copperPour) continue;
    if (!zone.filledPolygons?.length)
      markers.push({
        rule: 'zone-unfilled',
        message: `Zone ${zone.name || netName(board, zone.netId)} has no fill; refill (B)`,
        zoneUuid: zone.uuid,
      });
    for (const layer of zoneLayers(zone)) {
      const { report } = fillZoneLayer(c, board, { ...zone, islandRemoval: 'never' }, layer);
      if (report.islandsRemoved > 0)
        markers.push({
          rule: 'zone-island',
          message: `Zone on ${layer} has ${report.islandsRemoved} isolated copper island(s)`,
          zoneUuid: zone.uuid,
        });
      if (
        settings.padConnection === 'thermal' &&
        report.thermalPads > 0 &&
        settings.thermalSpokes < 2
      )
        markers.push({
          rule: 'zone-starved-thermal',
          message: `Thermal relief on ${layer} has ${settings.thermalSpokes} spoke(s); starved connection`,
          zoneUuid: zone.uuid,
        });
    }
  }
  for (const violation of keepoutViolations(board))
    markers.push({ rule: 'keepout', message: violation.message, zoneUuid: violation.zoneUuid });
  return markers;
}
