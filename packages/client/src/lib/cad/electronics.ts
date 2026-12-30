/**
 * Electronics integration engine (Fusion parity §16): board outline
 * from a sketch or body face, 3D PCB push (components as bodies),
 * mechanical keep-outs + enclosure fit, pull mechanical outline
 * changes back to the board, placement clearance vs enclosure walls,
 * electronics cooling handoff to a §11 thermal study, and ECAD
 * exchange status (STEP of the populated board, IDF). Pure geometry
 * over the link model; schematic/layout editing stays in the PCB
 * panel — `ELECTRONICS_SCOPE` states that in-product.
 */

import type {
  CadDesign,
  CadElectronicsComponent,
  CadElectronicsKeepOut,
  CadElectronicsLink,
  CadSimulationStudy,
  CadSketchEntity,
} from '@dockflow/plugin-cad/functions/cad-types';
import type { Board } from '@dockflow/plugin-pcb/functions/board';
import { exportIdf, exportStep } from '@dockflow/plugin-pcb/functions/interchange';
import { boardOutline, componentHeight } from '@dockflow/plugin-pcb/functions/view3d';

export const ELECTRONICS_SCOPE =
  'Schematic capture and PCB layout live in the PCB panel (the linked tool). ' +
  'The CAD panel owns the mechanical side: board outline, component bodies, ' +
  'keep-outs, enclosure fit and cooling. Outline changes pull back to the ' +
  'board as Edge.Cuts; component placement stays authored in PCB.';

type Point = [number, number];

const clamp = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;

export function polygonArea(polygon: Point[]): number {
  let area = 0;
  for (let i = 0; i < polygon.length; i++) {
    const [x1, y1] = polygon[i]!;
    const [x2, y2] = polygon[(i + 1) % polygon.length]!;
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
}

export function polygonBounds(polygon: Point[]) {
  const xs = polygon.map((p) => p[0]);
  const ys = polygon.map((p) => p[1]);
  return {
    min: [Math.min(...xs), Math.min(...ys)] as Point,
    max: [Math.max(...xs), Math.max(...ys)] as Point,
  };
}

export function pointInPolygon(point: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]!;
    const [xj, yj] = polygon[j]!;
    if (
      yi > point[1] !== yj > point[1] &&
      point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi
    )
      inside = !inside;
  }
  return inside;
}

function segmentDistance(point: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  const t =
    lengthSq === 0 ? 0 : clamp(((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / lengthSq, 0, 1);
  return Math.hypot(point[0] - (a[0] + t * dx), point[1] - (a[1] + t * dy));
}

/** Signed distance to the outline: positive inside, negative outside. */
export function outlineClearance(point: Point, polygon: Point[]): number {
  let min = Number.POSITIVE_INFINITY;
  for (let i = 0; i < polygon.length; i++)
    min = Math.min(min, segmentDistance(point, polygon[i]!, polygon[(i + 1) % polygon.length]!));
  return pointInPolygon(point, polygon) ? min : -min;
}

/**
 * Board outline from sketch entities: line endpoints chained into the
 * largest closed loop; a circle becomes a 64-gon. Arcs contribute
 * their endpoints + midpoint.
 */
export function outlineFromSketch(entities: CadSketchEntity[]): Point[] {
  const circle = entities.find((e) => e.type === 'circle');
  if (circle?.type === 'circle' && entities.length === 1) {
    return Array.from({ length: 64 }, (_, i) => {
      const angle = (i / 64) * Math.PI * 2;
      return [
        circle.cx + circle.r * Math.cos(angle),
        circle.cy + circle.r * Math.sin(angle),
      ] as Point;
    });
  }
  const points: Point[] = [];
  for (const entity of entities) {
    if (entity.type === 'circle') continue;
    points.push([entity.x1, entity.y1]);
    if (entity.type === 'arc') points.push([entity.xm, entity.ym]);
  }
  // Order by angle around the centroid — exact for convex outlines,
  // a sane board outline for the common rectangular/L shapes whose
  // vertices are the sketch endpoints.
  if (points.length < 3) return points;
  const cx = points.reduce((sum, p) => sum + p[0], 0) / points.length;
  const cy = points.reduce((sum, p) => sum + p[1], 0) / points.length;
  const unique = points.filter(
    (p, i) => points.findIndex((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6) === i,
  );
  return unique.sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
}

/** Board outline from a body face: the face's XY extent (bbox face). */
export function outlineFromBodyFace(bbox: { min: number[]; max: number[] }, insetMm = 0): Point[] {
  const [minX, minY] = [(bbox.min[0] ?? 0) + insetMm, (bbox.min[1] ?? 0) + insetMm];
  const [maxX, maxY] = [(bbox.max[0] ?? 0) - insetMm, (bbox.max[1] ?? 0) - insetMm];
  return [
    [minX, minY],
    [maxX, minY],
    [maxX, maxY],
    [minX, maxY],
  ];
}

/** Snapshot a KiCad board into a link (3D push: components as bodies). */
export function linkFromBoard(board: Board, name: string): CadElectronicsLink {
  const outline = boardOutline(board);
  const components: CadElectronicsComponent[] = board.footprints.map((fp) => ({
    reference: fp.reference,
    value: fp.value,
    libId: fp.libId,
    x: fp.x,
    y: fp.y,
    angleDeg: fp.angle,
    side: fp.layer.startsWith('B.') ? 'bottom' : 'top',
    widthMm: Math.max(0.1, fp.courtyardWidth),
    heightMm: Math.max(0.1, fp.courtyardHeight),
    bodyHeightMm: componentHeight(fp.libId),
  }));
  const link: CadElectronicsLink = {
    id: `pcb-${Date.now().toString(36)}`,
    name,
    source: 'kicad-board',
    outline,
    thicknessMm: board.thickness,
    components,
    keepOuts: [],
    placement: { origin: [0, 0, 0], rotationDeg: 0 },
    enclosureClearanceMm: 1,
    linkedAt: new Date().toISOString(),
  };
  link.syncedHash = electronicsHash(link);
  return link;
}

export function electronicsHash(link: CadElectronicsLink): string {
  const text = JSON.stringify([
    link.outline.map(([x, y]) => [Math.round(x * 1000), Math.round(y * 1000)]),
    link.components.map((c) => [c.reference, Math.round(c.x * 1000), Math.round(c.y * 1000)]),
    link.thicknessMm,
  ]);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Component body box in mechanical coordinates (placement applied). */
export function componentBox(link: CadElectronicsLink, component: CadElectronicsComponent) {
  const angle = ((link.placement.rotationDeg + component.angleDeg) * Math.PI) / 180;
  const boardAngle = (link.placement.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(boardAngle);
  const sin = Math.sin(boardAngle);
  const cx = link.placement.origin[0] + component.x * cos - component.y * sin;
  const cy = link.placement.origin[1] + component.x * sin + component.y * cos;
  const halfW = component.widthMm / 2;
  const halfH = component.heightMm / 2;
  const extentX = Math.abs(halfW * Math.cos(angle)) + Math.abs(halfH * Math.sin(angle));
  const extentY = Math.abs(halfW * Math.sin(angle)) + Math.abs(halfH * Math.cos(angle));
  const top = component.side === 'top';
  const zBase = link.placement.origin[2] + (top ? 0 : -link.thicknessMm);
  return {
    reference: component.reference,
    min: [cx - extentX, cy - extentY, top ? zBase : zBase - component.bodyHeightMm] as [
      number,
      number,
      number,
    ],
    max: [cx + extentX, cy + extentY, top ? zBase + component.bodyHeightMm : zBase] as [
      number,
      number,
      number,
    ],
  };
}

export interface ElectronicsFitReport {
  boardAreaMm2: number;
  componentCount: number;
  tallestTopMm: number;
  tallestBottomMm: number;
  /** Components violating enclosure walls / clearance. */
  wallViolations: Array<{ reference: string; clearanceMm: number; axis: string }>;
  /** Components inside a mechanical keep-out volume. */
  keepOutViolations: Array<{ reference: string; keepOut: string }>;
  /** Components whose courtyard leaves the board outline. */
  outlineViolations: Array<{ reference: string; clearanceMm: number }>;
  minWallClearanceMm: number | null;
  fits: boolean;
  stale: boolean;
}

/**
 * Enclosure fit check: every component body against the enclosure
 * interior (mechanical bbox), the required wall clearance, the
 * mechanical keep-outs, and the board outline itself.
 */
export function enclosureFit(
  link: CadElectronicsLink,
  enclosure: { min: number[]; max: number[] } | null,
): ElectronicsFitReport {
  const wallViolations: ElectronicsFitReport['wallViolations'] = [];
  const keepOutViolations: ElectronicsFitReport['keepOutViolations'] = [];
  const outlineViolations: ElectronicsFitReport['outlineViolations'] = [];
  let minWall: number | null = null;
  for (const component of link.components) {
    const box = componentBox(link, component);
    if (enclosure) {
      const clearances: Array<[string, number]> = [
        ['-x wall', box.min[0] - (enclosure.min[0] ?? 0)],
        ['+x wall', (enclosure.max[0] ?? 0) - box.max[0]],
        ['-y wall', box.min[1] - (enclosure.min[1] ?? 0)],
        ['+y wall', (enclosure.max[1] ?? 0) - box.max[1]],
        ['floor', box.min[2] - (enclosure.min[2] ?? 0)],
        ['lid', (enclosure.max[2] ?? 0) - box.max[2]],
      ];
      for (const [axis, clearance] of clearances) {
        minWall = minWall === null ? clearance : Math.min(minWall, clearance);
        if (clearance < link.enclosureClearanceMm)
          wallViolations.push({ reference: component.reference, clearanceMm: clearance, axis });
      }
    }
    for (const keepOut of link.keepOuts) {
      if (keepOut.side !== 'both' && keepOut.side !== component.side) continue;
      const dx = Math.abs(component.x - keepOut.x);
      const dy = Math.abs(component.y - keepOut.y);
      const inside =
        keepOut.kind === 'circle'
          ? Math.hypot(dx, dy) <
            keepOut.widthMm / 2 + Math.min(component.widthMm, component.heightMm) / 2
          : dx < (keepOut.widthMm + component.widthMm) / 2 &&
            dy < (keepOut.heightMm + component.heightMm) / 2;
      if (inside && component.bodyHeightMm > 0)
        keepOutViolations.push({ reference: component.reference, keepOut: keepOut.name });
    }
    const clearance = outlineClearance([component.x, component.y], link.outline);
    const needed = Math.min(component.widthMm, component.heightMm) / 2;
    if (clearance < needed)
      outlineViolations.push({ reference: component.reference, clearanceMm: clearance - needed });
  }
  return {
    boardAreaMm2: Math.abs(polygonArea(link.outline)),
    componentCount: link.components.length,
    tallestTopMm: Math.max(
      0,
      ...link.components.filter((c) => c.side === 'top').map((c) => c.bodyHeightMm),
    ),
    tallestBottomMm: Math.max(
      0,
      ...link.components.filter((c) => c.side === 'bottom').map((c) => c.bodyHeightMm),
    ),
    wallViolations,
    keepOutViolations,
    outlineViolations,
    minWallClearanceMm: minWall,
    fits:
      wallViolations.length === 0 &&
      keepOutViolations.length === 0 &&
      outlineViolations.length === 0,
    stale: link.syncedHash !== undefined && link.syncedHash !== electronicsHash(link),
  };
}

/**
 * Pull mechanical outline changes back to the board: Edge.Cuts
 * graphics for the new outline plus a diff report vs the synced one.
 */
export function pullOutlineToBoard(link: CadElectronicsLink, previousOutline: Point[]) {
  const graphics = link.outline.map(([x, y], i) => {
    const [nx, ny] = link.outline[(i + 1) % link.outline.length]!;
    return {
      uuid: `edge-${i}`,
      kind: 'line' as const,
      layer: 'Edge.Cuts',
      start: [x, y] as Point,
      end: [nx, ny] as Point,
      width: 0.1,
    };
  });
  const oldBounds = polygonBounds(previousOutline);
  const newBounds = polygonBounds(link.outline);
  return {
    graphics,
    report: {
      oldAreaMm2: Math.abs(polygonArea(previousOutline)),
      newAreaMm2: Math.abs(polygonArea(link.outline)),
      widthDeltaMm: newBounds.max[0] - newBounds.min[0] - (oldBounds.max[0] - oldBounds.min[0]),
      heightDeltaMm: newBounds.max[1] - newBounds.min[1] - (oldBounds.max[1] - oldBounds.min[1]),
      vertices: link.outline.length,
    },
  };
}

/**
 * Cooling handoff (§11): a thermal study whose heat-source loads are
 * the dissipating components, positioned at their placed centres.
 */
export function coolingStudy(link: CadElectronicsLink): CadSimulationStudy {
  const dissipating = link.components.filter((c) => (c.powerW ?? 0) > 0);
  return {
    id: `cooling-${link.id}`,
    name: `${link.name} cooling`,
    type: 'thermal',
    loads: dissipating.map((component, i) => {
      const box = componentBox(link, component);
      return {
        id: `heat-${i}`,
        kind: 'heat-source' as const,
        selector: {
          kind: 'sphere' as const,
          centre: [
            (box.min[0] + box.max[0]) / 2,
            (box.min[1] + box.max[1]) / 2,
            (box.min[2] + box.max[2]) / 2,
          ] as [number, number, number],
          radius: Math.max(1, component.widthMm / 2),
        },
        magnitude: component.powerW,
      };
    }),
    constraints: [
      { id: 'ambient', kind: 'fixed', selector: { kind: 'all' }, displacement: [0, 0, 0] },
    ],
  };
}

/** ECAD exchange: populated-board STEP + IDF from the link snapshot. */
export function ecadExchange(link: CadElectronicsLink, board: Board | null) {
  if (!board)
    return {
      status: 'snapshot-only' as const,
      note: 'Link holds a snapshot; re-import the .kicad_pcb for STEP/IDF of the live board.',
      step: null,
      idf: null,
    };
  return {
    status: 'live-board' as const,
    note: 'STEP carries substrate + component bodies; IDF 3.0 carries outline + placement.',
    step: exportStep(board, link.name),
    idf: exportIdf(board, link.name),
  };
}

export function normalizeElectronicsLink(link: CadElectronicsLink): CadElectronicsLink {
  return {
    ...link,
    name: link.name.slice(0, 120) || 'PCB',
    thicknessMm: clamp(link.thicknessMm, 0.2, 10),
    enclosureClearanceMm: clamp(link.enclosureClearanceMm, 0, 50),
    outline: link.outline
      .slice(0, 2000)
      .map(([x, y]) => [clamp(x, -10000, 10000), clamp(y, -10000, 10000)] as Point),
    components: link.components.slice(0, 5000).map((c) => ({
      ...c,
      widthMm: clamp(c.widthMm, 0.05, 1000),
      heightMm: clamp(c.heightMm, 0.05, 1000),
      bodyHeightMm: clamp(c.bodyHeightMm, 0, 500),
      powerW: c.powerW === undefined ? undefined : clamp(c.powerW, 0, 10000),
    })),
    keepOuts: link.keepOuts.slice(0, 500).map((k: CadElectronicsKeepOut) => ({
      ...k,
      widthMm: clamp(k.widthMm, 0.1, 10000),
      heightMm: clamp(k.heightMm, 0.1, 10000),
      clearanceHeightMm: clamp(k.clearanceHeightMm, 0, 1000),
    })),
  };
}

export function findElectronicsLink(design: CadDesign, linkId?: string): CadElectronicsLink | null {
  const links = design.electronicsLinks ?? [];
  return links.find((l) => l.id === linkId) ?? links[0] ?? null;
}
