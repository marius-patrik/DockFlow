import type { Board } from './board';
import { fillZoneLayer } from './fill-zone-layer';
import { zoneLayers } from './zone-layers';
import type { ZoneClipper, ZoneFillReport } from './zones';

/** Refill zones (all, or the named ones) into `filledPolygons`. */
export function refillZones(
  c: ZoneClipper,
  board: Board,
  uuids?: string[],
): { board: Board; reports: ZoneFillReport[] } {
  const reports: ZoneFillReport[] = [];
  const zones = board.zones.map((zone) => {
    if (uuids?.length && !uuids.includes(zone.uuid)) return zone;
    const filledPolygons = zoneLayers(zone).flatMap((layer) => {
      const { rings, report } = fillZoneLayer(c, board, zone, layer);
      reports.push(report);
      return rings.map((polygon) => ({ layer, polygon }));
    });
    return { ...zone, filledPolygons };
  });
  return { board: { ...board, zones }, reports };
}
