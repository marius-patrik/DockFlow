/** Part 2 of 2 — split from ../cam-additive.ts; entry re-exports all parts. */
import type {
  CadCamBounds,
  CadCamGeometry,
  CadCamMove,
  CadCamOperation,
  CadCamResult,
  CadCamSurface,
} from '../../cad-types';
import { offsetPolygon } from '../cam';
import { CamSurfaceModel, geometryBounds } from '../cam-surface';
import type { CuttingProcess, Pt, Vec3 } from './part-01';
import { CUTTING_PROCESSES, clamp } from './part-01';

/** Cut speed (mm/min) + power setting by process/material/thickness. */
export function cuttingParameters(
  process: CuttingProcess,
  materialId: string,
  thicknessMm: number,
): { speedMmMin: number; power: number; kerfMm: number; pierceSeconds: number } {
  const t = clamp(thicknessMm, 0.1, 100);
  const id = materialId.toLowerCase();
  const materialFactor =
    id.includes('aluminium') || id.includes('aluminum')
      ? 0.8
      : id.includes('stainless')
        ? 0.65
        : id.includes('wood') || id.includes('mdf') || id.includes('acrylic') || id.includes('abs')
          ? 1.6
          : 1;
  const base = CUTTING_PROCESSES[process];
  if (process === 'laser')
    return {
      speedMmMin: Math.round((9000 / (t + 1)) * materialFactor),
      power: Math.round(clamp(30 + t * 9, 10, 100)),
      kerfMm: base.kerfMm + t * 0.01,
      pierceSeconds: base.pierceSeconds + t * 0.15,
    };
  if (process === 'plasma')
    return {
      speedMmMin: Math.round((5200 / (t + 2)) * materialFactor),
      power: Math.round(clamp(25 + t * 7, 20, 200)),
      kerfMm: base.kerfMm + t * 0.04,
      pierceSeconds: base.pierceSeconds + t * 0.2,
    };
  return {
    speedMmMin: Math.round((1400 / (t + 2)) * materialFactor),
    power: Math.round(clamp(2500 + t * 60, 1000, 6200)),
    kerfMm: base.kerfMm + t * 0.01,
    pierceSeconds: base.pierceSeconds + t * 0.8,
  };
}

export interface CuttingResult {
  process: CuttingProcess;
  speedMmMin: number;
  power: number;
  kerfMm: number;
  moves: CadCamMove[];
  piercePoints: Pt[];
  cutLengthMm: number;
  timeSeconds: number;
  gcode: string;
  warnings: string[];
}

export function cuttingToolpath(input: {
  process: CuttingProcess;
  materialId: string;
  thicknessMm: number;
  profiles: Array<{ geometry: CadCamGeometry; hole?: boolean | undefined }>;
}): CuttingResult {
  const params = cuttingParameters(input.process, input.materialId, input.thicknessMm);
  const warnings: string[] = [];
  const contours: Pt[][] = [];
  for (const profile of input.profiles) {
    const bounds = geometryBounds(profile.geometry, { min: [0, 0, 0], max: [100, 100, 1] });
    let polygon: Pt[];
    if (profile.geometry.kind === 'polygon') polygon = profile.geometry.points;
    else if (profile.geometry.kind === 'circle') {
      polygon = Array.from({ length: 72 }, (_, i) => {
        const a = (i / 72) * Math.PI * 2;
        return [
          (profile.geometry as { cx: number }).cx +
            Math.cos(a) * (profile.geometry as { radius: number }).radius,
          (profile.geometry as { cy: number }).cy +
            Math.sin(a) * (profile.geometry as { radius: number }).radius,
        ] as Pt;
      });
    } else if (profile.geometry.kind === 'polyline') polygon = profile.geometry.points;
    else
      polygon = [
        [bounds.minX, bounds.minY],
        [bounds.maxX, bounds.minY],
        [bounds.maxX, bounds.maxY],
        [bounds.minX, bounds.maxY],
      ];
    // Kerf compensation: outer profiles grow by kerf/2, holes shrink.
    const compensated =
      profile.geometry.kind === 'polyline'
        ? polygon
        : offsetPolygon(polygon, (profile.hole ? -1 : 1) * (params.kerfMm / 2));
    if (!compensated || compensated.length === 0) {
      warnings.push('kerf compensation collapsed a profile (smaller than the kerf)');
      continue;
    }
    contours.push(compensated);
  }
  // Nearest-neighbour cut order from the origin; holes before outers
  // is the caller's ordering choice, preserved within equal distance.
  const ordered: Pt[][] = [];
  const remaining = [...contours];
  let cursor: Pt = [0, 0];
  while (remaining.length > 0) {
    let best = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    remaining.forEach((contour, i) => {
      const d = Math.hypot((contour[0]?.[0] ?? 0) - cursor[0], (contour[0]?.[1] ?? 0) - cursor[1]);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    const contour = remaining.splice(best, 1)[0]!;
    ordered.push(contour);
    cursor = contour[0]!;
  }

  const moves: CadCamMove[] = [];
  const piercePoints: Pt[] = [];
  let cutLength = 0;
  const lines: string[] = [
    `; ${CUTTING_PROCESSES[input.process].name} cut, kerf ${params.kerfMm.toFixed(2)}mm, ${params.speedMmMin} mm/min`,
    'G21 G90',
  ];
  for (const contour of ordered) {
    const [sx, sy] = contour[0]!;
    // Lead-in from a pierce point offset toward the centroid.
    const cx = contour.reduce((sum, p) => sum + p[0], 0) / contour.length;
    const cy = contour.reduce((sum, p) => sum + p[1], 0) / contour.length;
    const lead = Math.min(3, Math.hypot(cx - sx, cy - sy) / 2);
    const dirLen = Math.hypot(cx - sx, cy - sy) || 1;
    const pierce: Pt = [sx + ((cx - sx) / dirLen) * lead, sy + ((cy - sy) / dirLen) * lead];
    piercePoints.push(pierce);
    moves.push({ type: 'rapid', x: pierce[0], y: pierce[1], z: 5 });
    moves.push({ type: 'plunge', x: pierce[0], y: pierce[1], z: 0, feedMmMin: params.speedMmMin });
    lines.push(`G0 X${pierce[0].toFixed(3)} Y${pierce[1].toFixed(3)}`);
    lines.push(`M3 S${params.power} ; pierce ${CUTTING_PROCESSES[input.process].pierceSeconds}s`);
    let previous: Pt = pierce;
    for (const point of [...contour, contour[0]!]) {
      cutLength += Math.hypot(point[0] - previous[0], point[1] - previous[1]);
      moves.push({ type: 'feed', x: point[0], y: point[1], z: 0, feedMmMin: params.speedMmMin });
      lines.push(`G1 X${point[0].toFixed(3)} Y${point[1].toFixed(3)} F${params.speedMmMin}`);
      previous = point;
    }
    lines.push('M5');
    moves.push({ type: 'rapid', x: contour[0]?.[0] ?? 0, y: contour[0]?.[1] ?? 0, z: 5 });
  }
  lines.push('M2');
  const timeSeconds =
    (cutLength / params.speedMmMin) * 60 +
    piercePoints.length *
      (CUTTING_PROCESSES[input.process].pierceSeconds + input.thicknessMm * 0.2);
  return {
    process: input.process,
    speedMmMin: params.speedMmMin,
    power: params.power,
    kerfMm: params.kerfMm,
    moves,
    piercePoints,
    cutLengthMm: cutLength,
    timeSeconds,
    gcode: `${lines.join('\n')}\n`,
    warnings,
  };
}

export interface NestingPart {
  id: string;
  name?: string | undefined;
  widthMm: number;
  heightMm: number;
  quantity?: number | undefined;
  allowRotate?: boolean | undefined;
}

export interface NestingResult {
  sheetWidthMm: number;
  sheetHeightMm: number;
  placements: Array<{
    partId: string;
    sheet: number;
    x: number;
    y: number;
    widthMm: number;
    heightMm: number;
    rotated: boolean;
  }>;
  sheetsUsed: number;
  utilisation: number;
  unplaced: string[];
}

/** Shelf nesting for flat patterns / cutting blanks (multi-sheet). */
export function nestParts(input: {
  parts: NestingPart[];
  sheetWidthMm: number;
  sheetHeightMm: number;
  spacingMm?: number | undefined;
  marginMm?: number | undefined;
}): NestingResult {
  const spacing = clamp(input.spacingMm ?? 3, 0, 100);
  const margin = clamp(input.marginMm ?? 5, 0, 100);
  const usableW = input.sheetWidthMm - margin * 2;
  const usableH = input.sheetHeightMm - margin * 2;
  const expanded = input.parts.flatMap((part) =>
    Array.from({ length: Math.max(1, Math.round(part.quantity ?? 1)) }, () => part),
  );
  const sorted = [...expanded].sort(
    (a, b) => Math.max(b.widthMm, b.heightMm) - Math.max(a.widthMm, a.heightMm),
  );
  const placements: NestingResult['placements'] = [];
  const unplaced: string[] = [];
  let sheet = 0;
  let shelfY = margin;
  let shelfHeight = 0;
  let cursorX = margin;
  for (const part of sorted) {
    const orientations = [{ w: part.widthMm, h: part.heightMm, rotated: false }];
    if (part.allowRotate !== false && part.widthMm !== part.heightMm)
      orientations.push({ w: part.heightMm, h: part.widthMm, rotated: true });
    let placed = false;
    for (let attempt = 0; attempt < 3 && !placed; attempt++) {
      for (const orientation of orientations) {
        if (orientation.w > usableW || orientation.h > usableH) continue;
        if (cursorX + orientation.w > margin + usableW + 1e-9) continue;
        if (shelfY + Math.max(shelfHeight, orientation.h) > margin + usableH + 1e-9) continue;
        placements.push({
          partId: part.id,
          sheet,
          x: cursorX,
          y: shelfY,
          widthMm: orientation.w,
          heightMm: orientation.h,
          rotated: orientation.rotated,
        });
        cursorX += orientation.w + spacing;
        shelfHeight = Math.max(shelfHeight, orientation.h);
        placed = true;
        break;
      }
      if (placed) break;
      if (attempt === 0) {
        // New shelf on the same sheet.
        shelfY += shelfHeight + spacing;
        shelfHeight = 0;
        cursorX = margin;
      } else if (attempt === 1) {
        sheet++;
        shelfY = margin;
        shelfHeight = 0;
        cursorX = margin;
      }
    }
    if (!placed) unplaced.push(part.id);
  }
  const sheetsUsed = placements.length > 0 ? Math.max(...placements.map((p) => p.sheet)) + 1 : 0;
  const placedArea = placements.reduce((sum, p) => sum + p.widthMm * p.heightMm, 0);
  return {
    sheetWidthMm: input.sheetWidthMm,
    sheetHeightMm: input.sheetHeightMm,
    placements,
    sheetsUsed,
    utilisation:
      sheetsUsed > 0 ? placedArea / (sheetsUsed * input.sheetWidthMm * input.sheetHeightMm) : 0,
    unplaced,
  };
}

// --- inspection ------------------------------------------------------------

export interface InspectionResult {
  pointCount: number;
  meanDeviationMm: number;
  rmsDeviationMm: number;
  maxDeviationMm: number;
  withinToleranceFraction: number;
  pass: boolean;
  worst: Array<{ point: Vec3; deviationMm: number }>;
}

export function inspectionDeviation(input: {
  surface: CadCamSurface;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  baseZMm: number;
  measuredPoints: Vec3[];
  toleranceMm?: number | undefined;
}): InspectionResult {
  const tolerance = clamp(input.toleranceMm ?? 0.1, 0.001, 10);
  const op = {
    id: 'inspection',
    name: 'inspection',
    kind: 'parallel-finishing',
    toolId: '',
    geometry: {
      kind: 'rect',
      x: input.bounds.minX,
      y: input.bounds.minY,
      width: input.bounds.maxX - input.bounds.minX,
      height: input.bounds.maxY - input.bounds.minY,
    },
    depthMm: 1,
    surface: { ...input.surface, baseZMm: input.baseZMm },
  } as CadCamOperation;
  const model = new CamSurfaceModel(op, {
    setup: {} as never,
    stock: {
      min: [input.bounds.minX, input.bounds.minY, input.baseZMm],
      max: [input.bounds.maxX, input.bounds.maxY, input.baseZMm + 10],
    },
    machineAxes: 3,
    tool: {} as never,
    topZ: input.baseZMm + 1,
    depth: 1,
    stepover: 1,
    stepdown: 1,
    feed: 1,
    plungeFeed: 1,
    safeZ: input.baseZMm + 5,
    leave: 0,
  });
  const deviations = input.measuredPoints.map((point) => ({
    point,
    deviationMm: point[2] - model.height(point[0], point[1]),
  }));
  const count = deviations.length;
  const mean = count ? deviations.reduce((sum, d) => sum + d.deviationMm, 0) / count : 0;
  const rms = count
    ? Math.sqrt(deviations.reduce((sum, d) => sum + d.deviationMm ** 2, 0) / count)
    : 0;
  const within = deviations.filter((d) => Math.abs(d.deviationMm) <= tolerance).length;
  return {
    pointCount: count,
    meanDeviationMm: mean,
    rmsDeviationMm: rms,
    maxDeviationMm: count ? Math.max(...deviations.map((d) => Math.abs(d.deviationMm))) : 0,
    withinToleranceFraction: count ? within / count : 0,
    pass: count > 0 && within === count,
    worst: [...deviations]
      .sort((a, b) => Math.abs(b.deviationMm) - Math.abs(a.deviationMm))
      .slice(0, 10),
  };
}

/**
 * In-process stock verification: replay each operation's moves into a
 * heightmap and report remaining/gouge volume against the target
 * surface after every operation.
 */
export function stockVerification(input: {
  result: CadCamResult;
  stockBounds: CadCamBounds;
  surface: CadCamSurface;
  toolDiameterMm?: number | undefined;
}): Array<{
  operationId: string;
  name: string;
  remainingVolumeMm3: number;
  gougeVolumeMm3: number;
  completeFraction: number;
}> {
  const stock = input.stockBounds;
  const sizeX = Math.max(stock.max[0] - stock.min[0], 0.1);
  const sizeY = Math.max(stock.max[1] - stock.min[1], 0.1);
  const cell = clamp(Math.max(sizeX, sizeY) / 60, 0.25, 5);
  const gridX = Math.max(1, Math.ceil(sizeX / cell));
  const gridY = Math.max(1, Math.ceil(sizeY / cell));
  const heights = new Float64Array(gridX * gridY).fill(stock.max[2]);
  const op = {
    id: 'verify',
    name: 'verify',
    kind: 'parallel-finishing',
    toolId: '',
    geometry: { kind: 'rect', x: stock.min[0], y: stock.min[1], width: sizeX, height: sizeY },
    depthMm: stock.max[2] - stock.min[2],
    surface: input.surface,
  } as CadCamOperation;
  const model = new CamSurfaceModel(op, {
    setup: {} as never,
    stock,
    machineAxes: 3,
    tool: {} as never,
    topZ: stock.max[2],
    depth: stock.max[2] - stock.min[2],
    stepover: cell,
    stepdown: cell,
    feed: 1,
    plungeFeed: 1,
    safeZ: stock.max[2] + 5,
    leave: 0,
  });
  const radius = (input.toolDiameterMm ?? 6) / 2;
  const initialRemaining = () => {
    let volume = 0;
    for (let gy = 0; gy < gridY; gy++)
      for (let gx = 0; gx < gridX; gx++) {
        const x = stock.min[0] + (gx + 0.5) * cell;
        const y = stock.min[1] + (gy + 0.5) * cell;
        volume += Math.max(0, stock.max[2] - model.height(x, y)) * cell * cell;
      }
    return volume;
  };
  const initial = Math.max(initialRemaining(), 1e-9);
  const report: ReturnType<typeof stockVerification> = [];
  for (const operation of input.result.operations) {
    for (let i = 1; i < operation.moves.length; i++) {
      const a = operation.moves[i - 1]!;
      const b = operation.moves[i]!;
      if (b.type === 'rapid') continue;
      const dist = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      const steps = Math.max(1, Math.ceil(dist / (cell / 2)));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        const z = a.z + (b.z - a.z) * t;
        const gx0 = Math.max(0, Math.floor((x - radius - stock.min[0]) / cell));
        const gx1 = Math.min(gridX - 1, Math.floor((x + radius - stock.min[0]) / cell));
        const gy0 = Math.max(0, Math.floor((y - radius - stock.min[1]) / cell));
        const gy1 = Math.min(gridY - 1, Math.floor((y + radius - stock.min[1]) / cell));
        for (let gy = gy0; gy <= gy1; gy++)
          for (let gx = gx0; gx <= gx1; gx++) {
            const cx = stock.min[0] + (gx + 0.5) * cell;
            const cy = stock.min[1] + (gy + 0.5) * cell;
            if (Math.hypot(cx - x, cy - y) <= radius) {
              const idx = gy * gridX + gx;
              if (z < (heights[idx] ?? 0)) heights[idx] = z;
            }
          }
      }
    }
    let remaining = 0;
    let gouge = 0;
    for (let gy = 0; gy < gridY; gy++)
      for (let gx = 0; gx < gridX; gx++) {
        const x = stock.min[0] + (gx + 0.5) * cell;
        const y = stock.min[1] + (gy + 0.5) * cell;
        const target = model.height(x, y);
        const height = heights[gy * gridX + gx] ?? 0;
        remaining += Math.max(0, height - target) * cell * cell;
        gouge += Math.max(0, target - height) * cell * cell;
      }
    report.push({
      operationId: operation.operationId,
      name: operation.name,
      remainingVolumeMm3: remaining,
      gougeVolumeMm3: gouge,
      completeFraction: clamp(1 - remaining / initial, 0, 1),
    });
  }
  return report;
}
