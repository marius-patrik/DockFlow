import { type Board, padPosition } from './board';
import { normalizeZoneSettings } from './normalize-zone-settings';
import { pointInPolygon } from './point-in-polygon';
import { zoneLayers } from './zone-layers';
import type { KeepoutViolation } from './zones';

/** Items sitting inside a rule area that forbids them. */
export function keepoutViolations(board: Board): KeepoutViolation[] {
  const violations: KeepoutViolation[] = [];
  for (const zone of board.zones) {
    const keepout = normalizeZoneSettings(zone).keepout;
    if (!Object.values(keepout).some(Boolean)) continue;
    const layers = zoneLayers(zone);
    const label = zone.name || `zone ${zone.uuid.slice(0, 8)}`;
    if (keepout.tracks)
      for (const track of board.tracks)
        if (layers.includes(track.layer) && pointInPolygon(track.start, zone.polygon))
          violations.push({
            zoneUuid: zone.uuid,
            zoneName: label,
            kind: 'track',
            message: `Track on ${track.layer} inside keepout ${label}`,
            x: track.start[0],
            y: track.start[1],
          });
    if (keepout.vias)
      for (const via of board.vias)
        if (pointInPolygon([via.x, via.y], zone.polygon))
          violations.push({
            zoneUuid: zone.uuid,
            zoneName: label,
            kind: 'via',
            message: `Via inside keepout ${label}`,
            x: via.x,
            y: via.y,
          });
    for (const footprint of board.footprints) {
      if (
        keepout.footprints &&
        layers.includes(footprint.layer) &&
        pointInPolygon([footprint.x, footprint.y], zone.polygon)
      )
        violations.push({
          zoneUuid: zone.uuid,
          zoneName: label,
          kind: 'footprint',
          message: `Footprint ${footprint.reference} inside keepout ${label}`,
          x: footprint.x,
          y: footprint.y,
        });
      if (keepout.pads)
        for (const pad of footprint.pads) {
          const centre = padPosition(footprint, pad);
          if (pointInPolygon(centre, zone.polygon))
            violations.push({
              zoneUuid: zone.uuid,
              zoneName: label,
              kind: 'pad',
              message: `Pad ${footprint.reference}.${pad.number} inside keepout ${label}`,
              x: centre[0],
              y: centre[1],
            });
        }
    }
  }
  return violations;
}
