/**
 * Copper zones, keepouts and copper graphics (slice 24,
 * .agents/notes/requirements/kicad.md §5): zone settings normalisation, zone manager
 * ordering, corner smoothing, hatched fill lines, thermal-relief spokes,
 * Clipper2-backed zone fill (clearance cutouts around foreign copper,
 * thermal/solid/none pad connection, higher-priority and keepout
 * subtraction, minimum-thickness opening, island removal), keepout
 * violation checks, copper graphic shapes and net ties. Pure functions
 * over the board model; the fill boolean work runs server-side through
 * the injected Clipper2 handle (same contract as the illustrator
 * pathfinder), and the panel + `kicad.zones.*` procedures share it.
 */
import {
  boolRings,
  type ClipperLike,
  fromClipperPaths,
  type Ring,
  toClipperPaths,
} from '@dockflow/plugin-vector/functions/illustrator/pathfinder';

import {
  type Board,
  type BoardGraphic,
  netName,
  padLayer,
  padPosition,
  type Zone,
  type ZoneKeepout,
} from '@dockflow/plugin-pcb/functions/board';
import { newUuid } from '@dockflow/plugin-pcb/functions/schematic';
import {
  boolRings,
  type ClipperLike,
  fromClipperPaths,
  type Ring,
  toClipperPaths,
} from '@dockflow/plugin-vector/functions/pathfinder';

export type Point = [number, number];
export interface ZoneClipper extends ClipperLike {
  JoinType: { Round: unknown };
  EndType: { Polygon: unknown };
  InflatePathsD(
    paths: unknown,
    delta: number,
    join: unknown,
    end: unknown,
    miter: number,
    precision: number,
  ): {
    size(): number;
    get(i: number): { size(): number; get(j: number): { x: number; y: number } };
  };
}

export function zoneLayers(zone: Zone): string[] {
  return zone.layers?.length ? [...zone.layers] : [zone.layer];
}
export const isKeepoutZone = (zone: Zone) =>
  !!zone.keepout && Object.values(zone.keepout).some(Boolean);

const clamp = (value: unknown, min: number, max: number, fallback: number) => {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
};

export type NormalizedZoneSettings = {
  [K in
    | 'priority'
    | 'clearance'
    | 'hatch'
    | 'hatchPitch'
    | 'padConnection'
    | 'minThickness'
    | 'filledAreasThickness'
    | 'fillEnabled'
    | 'fillMode'
    | 'hatchThickness'
    | 'hatchGap'
    | 'hatchOrientation'
    | 'thermalGap'
    | 'thermalBridgeWidth'
    | 'thermalSpokes'
    | 'thermalSpokeAngle'
    | 'smoothing'
    | 'smoothingRadius'
    | 'islandRemoval'
    | 'islandAreaMin']-?: NonNullable<Zone[K]>;
} & { keepout: ZoneKeepout };

/** Junk-tolerant zone settings, KiCad defaults. */
export function normalizeZoneSettings(input: unknown): NormalizedZoneSettings {
  const raw = (input ?? {}) as Partial<Zone>;
  const keepout = (raw.keepout ?? {}) as Partial<ZoneKeepout>;
  return {
    priority: Math.round(clamp(raw.priority, -1000, 1000, 0)),
    clearance: clamp(raw.clearance, 0, 10, 0.5),
    hatch: raw.hatch === 'none' || raw.hatch === 'full' ? raw.hatch : 'edge',
    hatchPitch: clamp(raw.hatchPitch, 0.05, 10, 0.5),
    padConnection: ['solid', 'none', 'thru-hole-thermal'].includes(raw.padConnection ?? '')
      ? (raw.padConnection as Zone['padConnection'] & string)
      : 'thermal',
    minThickness: clamp(raw.minThickness, 0.01, 10, 0.25),
    filledAreasThickness: raw.filledAreasThickness === true,
    fillEnabled: raw.fillEnabled !== false,
    fillMode: raw.fillMode === 'hatched' ? 'hatched' : 'solid',
    hatchThickness: clamp(raw.hatchThickness, 0.01, 10, 0.5),
    hatchGap: clamp(raw.hatchGap, 0.01, 10, 0.5),
    hatchOrientation: clamp(raw.hatchOrientation, -180, 180, 0),
    thermalGap: clamp(raw.thermalGap, 0, 10, 0.5),
    thermalBridgeWidth: clamp(raw.thermalBridgeWidth, 0.01, 10, 0.5),
    thermalSpokes: Math.round(clamp(raw.thermalSpokes, 0, 16, 4)),
    thermalSpokeAngle: clamp(raw.thermalSpokeAngle, -180, 180, 45),
    smoothing: raw.smoothing === 'chamfer' || raw.smoothing === 'fillet' ? raw.smoothing : 'none',
    smoothingRadius: clamp(raw.smoothingRadius, 0, 50, 0),
    islandRemoval:
      raw.islandRemoval === 'never' || raw.islandRemoval === 'below-area'
        ? raw.islandRemoval
        : 'always',
    islandAreaMin: clamp(raw.islandAreaMin, 0, 100000, 0),
    keepout: {
      tracks: keepout.tracks === true,
      vias: keepout.vias === true,
      pads: keepout.pads === true,
      copperPour: keepout.copperPour === true,
      footprints: keepout.footprints === true,
    },
  };
}

export function createZone(input: {
  netId: number;
  layers: string[];
  polygon: Point[];
  name?: string | undefined;
  settings?: unknown;
}): Zone {
  const layers = input.layers.length ? input.layers : ['F.Cu'];
  return {
    uuid: newUuid(),
    netId: input.netId,
    layer: layers[0] as string,
    layers,
    ...(input.name ? { name: input.name } : {}),
    polygon: input.polygon,
    ...normalizeZoneSettings(input.settings),
  };
}

/** Copy every fill/keepout setting (not geometry, net or layers). */
export function copyZoneSettings(from: Zone, to: Zone): Zone {
  return { ...to, ...normalizeZoneSettings(from) };
}

export const ringArea = (ring: Ring) =>
  ring.reduce((sum, [x, y], i) => {
    const [nx, ny] = ring[(i + 1) % ring.length] as Point;
    return sum + (x * ny - nx * y) / 2;
  }, 0);
export const polygonArea = (polygon: Point[]) => Math.abs(ringArea(polygon));

export function pointInPolygon(point: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i] as Point;
    const [xj, yj] = polygon[j] as Point;
    if (
      yi > point[1] !== yj > point[1] &&
      point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi
    )
      inside = !inside;
  }
  return inside;
}

/** Chamfer/fillet every polygon corner by `radius` mm. */
export function smoothPolygon(
  polygon: Point[],
  smoothing: Zone['smoothing'],
  radius: number,
): Point[] {
  if (!smoothing || smoothing === 'none' || radius <= 0 || polygon.length < 3) return polygon;
  const out: Point[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const prev = polygon[(i + polygon.length - 1) % polygon.length] as Point;
    const corner = polygon[i] as Point;
    const next = polygon[(i + 1) % polygon.length] as Point;
    const toward = (to: Point, distance: number): Point => {
      const length = Math.hypot(to[0] - corner[0], to[1] - corner[1]) || 1;
      const d = Math.min(distance, length / 2);
      return [
        corner[0] + ((to[0] - corner[0]) / length) * d,
        corner[1] + ((to[1] - corner[1]) / length) * d,
      ];
    };
    const a = toward(prev, radius);
    const b = toward(next, radius);
    if (smoothing === 'chamfer') {
      out.push(a, b);
    } else {
      // Quadratic arc approximation through the corner.
      for (let step = 0; step <= 6; step++) {
        const t = step / 6;
        out.push([
          (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * corner[0] + t * t * b[0],
          (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * corner[1] + t * t * b[1],
        ]);
      }
    }
  }
  return out;
}

/** Hatched-fill line segments clipped to the filled rings (even-odd). */
export function hatchLines(
  rings: Ring[],
  gap: number,
  orientationDeg: number,
): Array<[Point, Point]> {
  if (!rings.length || gap <= 0) return [];
  const angle = (orientationDeg * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rotate = ([x, y]: Point): Point => [x * cos + y * sin, -x * sin + y * cos];
  const unrotate = ([x, y]: Point): Point => [x * cos - y * sin, x * sin + y * cos];
  const rotated = rings.map((ring) => ring.map(rotate));
  const ys = rotated.flatMap((ring) => ring.map(([, y]) => y));
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const segments: Array<[Point, Point]> = [];
  for (let y = Math.ceil(minY / gap) * gap; y <= maxY; y += gap) {
    const crossings: number[] = [];
    for (const ring of rotated) {
      for (let i = 0; i < ring.length; i++) {
        const [x1, y1] = ring[i] as Point;
        const [x2, y2] = ring[(i + 1) % ring.length] as Point;
        if (y1 > y !== y2 > y) crossings.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
      }
    }
    crossings.sort((a, b) => a - b);
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      segments.push([
        unrotate([crossings[i] as number, y]),
        unrotate([crossings[i + 1] as number, y]),
      ]);
    }
  }
  return segments;
}

/** Thermal-relief spoke rectangles bridging a pad to the zone fill. */
export function thermalSpokes(
  centre: Point,
  padRadius: number,
  gap: number,
  bridgeWidth: number,
  count: number,
  angleDeg: number,
): Ring[] {
  const spokes: Ring[] = [];
  for (let i = 0; i < count; i++) {
    const angle = ((angleDeg + (360 / Math.max(1, count)) * i) * Math.PI) / 180;
    const dir: Point = [Math.cos(angle), Math.sin(angle)];
    const perp: Point = [-dir[1], dir[0]];
    const inner = Math.max(0, padRadius - bridgeWidth / 2);
    const outer = padRadius + gap + bridgeWidth;
    const at = (along: number, across: number): Point => [
      centre[0] + dir[0] * along + perp[0] * across,
      centre[1] + dir[1] * along + perp[1] * across,
    ];
    spokes.push([
      at(inner, -bridgeWidth / 2),
      at(outer, -bridgeWidth / 2),
      at(outer, bridgeWidth / 2),
      at(inner, bridgeWidth / 2),
    ]);
  }
  return spokes;
}

function inflate(c: ZoneClipper, rings: Ring[], delta: number): Ring[] {
  if (!rings.length || delta === 0) return rings;
  return fromClipperPaths(
    c.InflatePathsD(toClipperPaths(c, rings), delta, c.JoinType.Round, c.EndType.Polygon, 2, 3),
  );
}

const circleRing = (centre: Point, radius: number, segments = 24): Ring =>
  Array.from({ length: segments }, (_, i) => {
    const angle = (i / segments) * Math.PI * 2;
    return [centre[0] + radius * Math.cos(angle), centre[1] + radius * Math.sin(angle)] as Point;
  });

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

export interface ZoneFillReport {
  uuid: string;
  name: string;
  net: string;
  layer: string;
  outlineAreaMm2: number;
  filledAreaMm2: number;
  ringCount: number;
  islandsRemoved: number;
  thermalPads: number;
  spokes: number;
  hatchSegments: number;
}

interface FillResult {
  rings: Ring[];
  report: ZoneFillReport;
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

export interface ZoneManagerEntry {
  uuid: string;
  name: string;
  net: string;
  netId: number;
  layers: string[];
  priority: number;
  fillMode: string;
  padConnection: string;
  keepout: ZoneKeepout;
  outlineAreaMm2: number;
  filledAreaMm2: number;
  filled: boolean;
}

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

/** Assign descending priorities from a manager order (first = highest). */
export function reorderZonePriorities(board: Board, orderedUuids: string[]): Board {
  const rank = new Map(orderedUuids.map((uuid, i) => [uuid, orderedUuids.length - i]));
  return {
    ...board,
    zones: board.zones.map((zone) =>
      rank.has(zone.uuid) ? { ...zone, priority: rank.get(zone.uuid) as number } : zone,
    ),
  };
}

export interface KeepoutViolation {
  zoneUuid: string;
  zoneName: string;
  kind: 'track' | 'via' | 'pad' | 'footprint';
  message: string;
  x: number;
  y: number;
}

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

export interface ZoneDrcMarker {
  rule: 'zone-unfilled' | 'zone-island' | 'zone-starved-thermal' | 'keepout';
  message: string;
  zoneUuid: string;
}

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

/** Filled copper graphic shape (polygon on a copper layer). */
export function copperShape(input: {
  layer: string;
  polygon: Point[];
  netId?: number | undefined;
}): BoardGraphic {
  return {
    uuid: newUuid(),
    kind: 'polygon',
    layer: input.layer,
    start: input.polygon[0] ?? [0, 0],
    end: input.polygon[1] ?? [0, 0],
    width: 0,
    polygon: input.polygon,
    filled: true,
    ...(input.netId !== undefined ? { netId: input.netId } : {}),
  };
}

/** Nets a copper polygon touches (pads/tracks/vias inside it) — net ties. */
export function netTieNets(board: Board, polygon: Point[], layer: string): string[] {
  const nets = new Set<string>();
  for (const footprint of board.footprints)
    for (const pad of footprint.pads)
      if (
        (pad.type === 'thru_hole' || padLayer(footprint, pad) === layer) &&
        pointInPolygon(padPosition(footprint, pad), polygon)
      )
        nets.add(netName(board, pad.netId));
  for (const track of board.tracks)
    if (track.layer === layer && pointInPolygon(track.start, polygon))
      nets.add(netName(board, track.netId));
  for (const via of board.vias)
    if (pointInPolygon([via.x, via.y], polygon)) nets.add(netName(board, via.netId));
  return [...nets].filter(Boolean).sort();
}

export interface ZoneRefillPolicy {
  refillOnSave: boolean;
  refillOnExport: boolean;
}
export const normalizeRefillPolicy = (input: unknown): ZoneRefillPolicy => {
  const raw = (input ?? {}) as Partial<ZoneRefillPolicy>;
  return { refillOnSave: raw.refillOnSave === true, refillOnExport: raw.refillOnExport !== false };
};
