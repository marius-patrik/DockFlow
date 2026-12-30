import { boolRings } from '@dockflow/plugin-vector/functions/illustrator/bool-rings';
import { fromClipperPaths } from '@dockflow/plugin-vector/functions/illustrator/from-clipper-paths';
import type { Ring } from '@dockflow/plugin-vector/functions/illustrator/pathfinder';
import { toClipperPaths } from '@dockflow/plugin-vector/functions/illustrator/to-clipper-paths';
import { type Board, netName, padLayer, padPosition, type Zone } from './board';
import { hatchLines } from './hatch-lines';
import { normalizeZoneSettings } from './normalize-zone-settings';
import { pointInPolygon } from './point-in-polygon';
import { polygonArea } from './polygon-area';
import { ringArea } from './ring-area';
import { smoothPolygon } from './smooth-polygon';
import { thermalSpokes } from './thermal-spokes';
import { zoneLayers } from './zone-layers';
import type { FillResult, Point, ZoneClipper } from './zones';
import { circleRing } from './zones-circle-ring';

function inflate(c: ZoneClipper, rings: Ring[], delta: number): Ring[] {
  if (!rings.length || delta === 0) return rings;
  return fromClipperPaths(
    c.InflatePathsD(toClipperPaths(c, rings), delta, c.JoinType.Round, c.EndType.Polygon, 2, 3),
  );
}

function padRing(board: Board, footprintIndex: number, padIndex: number): Ring {
  const footprint = board.footprints[footprintIndex] as Board['footprints'][number];
  const pad = footprint.pads[padIndex] as Board['footprints'][number]['pads'][number];
  const centre = padPosition(footprint, pad);
  if (pad.shape === 'circle') return circleRing(centre, Math.max(pad.width, pad.height) / 2);
  const radians = (footprint.angle * Math.PI) / 180;
  const flip = footprint.layer === 'B.Cu' ? -1 : 1;
  return (
    [
      [-pad.width / 2, -pad.height / 2],
      [pad.width / 2, -pad.height / 2],
      [pad.width / 2, pad.height / 2],
      [-pad.width / 2, pad.height / 2],
    ] as Point[]
  ).map(([x, y]) => [
    centre[0] + flip * x * Math.cos(radians) - y * Math.sin(radians),
    centre[1] + flip * x * Math.sin(radians) + y * Math.cos(radians),
  ]);
}

/** Fill one zone on one layer against the board's copper. */
export function fillZoneLayer(c: ZoneClipper, board: Board, zone: Zone, layer: string): FillResult {
  const settings = normalizeZoneSettings(zone);
  const outline = smoothPolygon(zone.polygon, settings.smoothing, settings.smoothingRadius);
  const empty: FillResult = {
    rings: [],
    report: {
      uuid: zone.uuid,
      name: zone.name ?? '',
      net: netName(board, zone.netId),
      layer,
      outlineAreaMm2: polygonArea(outline),
      filledAreaMm2: 0,
      ringCount: 0,
      islandsRemoved: 0,
      thermalPads: 0,
      spokes: 0,
      hatchSegments: 0,
    },
  };
  if (!settings.fillEnabled || settings.keepout.copperPour || outline.length < 3) return empty;

  const clearanceObstacles: Ring[] = [];
  const thermalCuts: Ring[] = [];
  const spokeRings: Ring[] = [];
  const connectionPoints: Point[] = [];
  let thermalPads = 0;

  board.footprints.forEach((footprint, fi) => {
    footprint.pads.forEach((pad, pi) => {
      const onLayer = pad.type === 'thru_hole' ? true : padLayer(footprint, pad) === layer;
      if (!onLayer) return;
      const centre = padPosition(footprint, pad);
      const ring = padRing(board, fi, pi);
      if (pad.netId !== zone.netId) {
        clearanceObstacles.push(ring);
        return;
      }
      connectionPoints.push(centre);
      const connection =
        settings.padConnection === 'thru-hole-thermal'
          ? pad.type === 'thru_hole'
            ? 'thermal'
            : 'solid'
          : settings.padConnection;
      if (connection === 'none') clearanceObstacles.push(ring);
      else if (connection === 'thermal') {
        thermalPads++;
        thermalCuts.push(ring);
        spokeRings.push(
          ...thermalSpokes(
            centre,
            Math.max(pad.width, pad.height) / 2,
            settings.thermalGap,
            settings.thermalBridgeWidth,
            settings.thermalSpokes,
            settings.thermalSpokeAngle,
          ),
        );
      }
    });
  });
  for (const track of board.tracks) {
    if (track.layer !== layer) continue;
    if (track.netId === zone.netId) {
      connectionPoints.push(track.start, track.end);
      continue;
    }
    clearanceObstacles.push(
      inflate(c, [[track.start, track.end, track.end]], track.width / 2)[0] ??
        circleRing(track.start, track.width / 2),
    );
  }
  for (const via of board.vias) {
    if (via.netId === zone.netId) {
      connectionPoints.push([via.x, via.y]);
      continue;
    }
    clearanceObstacles.push(circleRing([via.x, via.y], via.size / 2));
  }
  // Higher-priority foreign zones and copper-pour keepouts cut this fill.
  for (const other of board.zones) {
    if (other.uuid === zone.uuid || !zoneLayers(other).includes(layer)) continue;
    const otherSettings = normalizeZoneSettings(other);
    if (otherSettings.keepout.copperPour) clearanceObstacles.push(other.polygon);
    else if (other.netId !== zone.netId && other.priority > zone.priority)
      clearanceObstacles.push(other.polygon);
  }

  let rings: Ring[] = [outline];
  if (clearanceObstacles.length)
    rings = boolRings(c, 'difference', rings, inflate(c, clearanceObstacles, settings.clearance));
  if (thermalCuts.length)
    rings = boolRings(c, 'difference', rings, inflate(c, thermalCuts, settings.thermalGap));
  if (spokeRings.length) {
    const clipped = boolRings(c, 'intersect', spokeRings, [outline]);
    rings = boolRings(c, 'union', rings, clipped);
  }
  // Minimum thickness: morphological opening removes necks/islands thinner
  // than the minimum while preserving the surviving outline.
  if (settings.minThickness > 0 && rings.length) {
    const eroded = inflate(c, rings, -settings.minThickness / 2);
    rings = eroded.length ? inflate(c, eroded, settings.minThickness / 2) : [];
    // Opening can sever thermal spokes; re-union them clipped to outline.
    if (spokeRings.length && rings.length)
      rings = boolRings(c, 'union', rings, boolRings(c, 'intersect', spokeRings, [outline]));
  }

  // Island removal: group holes under their outer ring, keep components
  // that touch same-net copper (or per the island policy).
  const outers = rings.filter((ring) => ringArea(ring) > 0);
  const holes = rings.filter((ring) => ringArea(ring) <= 0);
  const components = outers.map((outer) => {
    const own = holes.filter((hole) => pointInPolygon(hole[0] as Point, outer));
    const area =
      Math.abs(ringArea(outer)) - own.reduce((sum, hole) => sum + Math.abs(ringArea(hole)), 0);
    // A thermal pad centre sits inside its own relief hole; the spokes
    // bridge it, so containment in the outer ring is the connection test.
    const connected = connectionPoints.some((point) => pointInPolygon(point, outer));
    return { rings: [outer, ...own], area, connected };
  });
  let islandsRemoved = 0;
  const kept = components.filter((component) => {
    if (component.connected || settings.islandRemoval === 'never') return true;
    const remove = settings.islandRemoval === 'always' || component.area < settings.islandAreaMin;
    if (remove) islandsRemoved++;
    return !remove;
  });
  rings = kept.flatMap((component) => component.rings);

  const filledArea = kept.reduce((sum, component) => sum + component.area, 0);
  return {
    rings,
    report: {
      ...empty.report,
      filledAreaMm2: filledArea,
      ringCount: rings.length,
      islandsRemoved,
      thermalPads,
      spokes: spokeRings.length,
      hatchSegments:
        settings.fillMode === 'hatched'
          ? hatchLines(
              rings,
              settings.hatchThickness + settings.hatchGap,
              settings.hatchOrientation,
            ).length
          : 0,
    },
  };
}
