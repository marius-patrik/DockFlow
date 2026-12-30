/** Part 1 of 2 — split from ../cam.ts; entry re-exports all parts. */

import { omitUndefined } from '@dockflow/lib/omit-undefined';
import type {
  CadCamBounds,
  CadCamGeometry,
  CadCamMachine,
  CadCamMove,
  CadCamOperation,
  CadCamOperationTemplate,
  CadCamSetup,
  CadCamTool,
  CadDesign,
} from '../../cad-types';

export const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(v) ? v : min));
export type Pt = [number, number];

export const CAM_TOOL_LIBRARY: CadCamTool[] = [
  tool('em6-flat', '6mm flat end mill', 'flat-endmill', 6, 4, 1),
  tool('em10-flat', '10mm flat end mill', 'flat-endmill', 10, 4, 2),
  tool('em3-flat', '3mm flat end mill', 'flat-endmill', 3, 2, 3),
  tool('em6-ball', '6mm ball end mill', 'ball-endmill', 6, 2, 4, { cornerRadiusMm: 3 }),
  tool('em10-bull', '10mm bull-nose end mill', 'bull-nose', 10, 4, 5, { cornerRadiusMm: 1 }),
  tool('drill5', '5mm drill', 'drill', 5, 2, 6, { angleDeg: 118 }),
  tool('drill85', '8.5mm drill', 'drill', 8.5, 2, 7, { angleDeg: 118 }),
  tool('tap-m6', 'M6 tap', 'tap', 6, 3, 8, { threadPitchMm: 1, material: 'hss' }),
  tool('tap-m10', 'M10 tap', 'tap', 10, 4, 9, { threadPitchMm: 1.5, material: 'hss' }),
  tool('chamfer90', '90° chamfer mill', 'chamfer', 10, 2, 10, { angleDeg: 90 }),
  tool('vbit60', '60° V-bit', 'v-bit', 12.7, 1, 11, { angleDeg: 60 }),
  tool('turn-cnmg', 'CNMG turning tool', 'turning', 12, 1, 12, { cornerRadiusMm: 0.8 }),
  tool('bore12', '12mm boring bar', 'boring-bar', 12, 1, 13, { cornerRadiusMm: 0.4 }),
];

export function tool(
  id: string,
  name: string,
  kind: CadCamTool['kind'],
  diameterMm: number,
  flutes: number,
  toolNumber: number,
  extra: Partial<CadCamTool> = {},
): CadCamTool {
  return {
    id,
    name,
    kind,
    diameterMm,
    flutes,
    fluteLengthMm: diameterMm * 3,
    overallLengthMm: diameterMm * 8,
    material: 'carbide',
    holderDiameterMm: Math.max(16, diameterMm * 2),
    holderLengthMm: 50,
    stickOutMm: diameterMm * 4,
    toolNumber,
    ...extra,
  };
}

export const CAM_MACHINES: [CadCamMachine, ...CadCamMachine[]] = [
  machine('mill-3axis', 'Generic 3-axis mill', 'mill', 3, [600, 400, 400], 12000, 8000, 'fanuc'),
  machine('haas-vf2', 'Haas VF-2 class mill', 'mill', 3, [762, 406, 508], 8100, 12700, 'haas'),
  machine('grbl-router', 'GRBL CNC router', 'mill', 3, [800, 800, 120], 24000, 5000, 'grbl'),
  machine('marlin-printer-mill', 'Marlin mill', 'mill', 3, [300, 300, 100], 10000, 3000, 'marlin'),
  machine(
    'mazak-millturn',
    'Mazak mill-turn',
    'mill-turn',
    5,
    [500, 500, 500],
    12000,
    10000,
    'mazak',
  ),
  machine('lathe-2axis', 'Generic 2-axis lathe', 'turn', 3, [300, 200, 200], 4000, 5000, 'fanuc'),
];

export function machine(
  id: string,
  name: string,
  kind: CadCamMachine['kind'],
  axes: CadCamMachine['axes'],
  travelMm: [number, number, number],
  maxSpindleRpm: number,
  maxFeedMmMin: number,
  postId: CadCamMachine['postId'],
): CadCamMachine {
  return { id, name, kind, axes, travelMm, maxSpindleRpm, maxFeedMmMin, postId };
}

/** Cutting-data presets: surface speed + chip load per workpiece group. */
export type CamMaterialGroup =
  'aluminium' | 'brass' | 'steel' | 'stainless' | 'titanium' | 'plastic' | 'wood';
export const CAM_CUTTING_PRESETS: Record<
  CamMaterialGroup,
  { surfaceSpeedMMin: number; chipLoadMm: number; drillFeedPerRevMm: number }
> = {
  aluminium: { surfaceSpeedMMin: 300, chipLoadMm: 0.05, drillFeedPerRevMm: 0.15 },
  brass: { surfaceSpeedMMin: 180, chipLoadMm: 0.04, drillFeedPerRevMm: 0.12 },
  steel: { surfaceSpeedMMin: 120, chipLoadMm: 0.03, drillFeedPerRevMm: 0.1 },
  stainless: { surfaceSpeedMMin: 80, chipLoadMm: 0.025, drillFeedPerRevMm: 0.08 },
  titanium: { surfaceSpeedMMin: 50, chipLoadMm: 0.02, drillFeedPerRevMm: 0.06 },
  plastic: { surfaceSpeedMMin: 250, chipLoadMm: 0.06, drillFeedPerRevMm: 0.2 },
  wood: { surfaceSpeedMMin: 400, chipLoadMm: 0.1, drillFeedPerRevMm: 0.3 },
};

export function camMaterialGroup(materialId: string): CamMaterialGroup {
  const id = materialId.toLowerCase();
  if (id.includes('aluminium') || id.includes('aluminum')) return 'aluminium';
  if (id.includes('stainless')) return 'stainless';
  if (id.includes('titanium')) return 'titanium';
  if (id.includes('brass') || id.includes('copper') || id.includes('bronze')) return 'brass';
  if (id.includes('abs') || id.includes('pla') || id.includes('nylon') || id.includes('acrylic'))
    return 'plastic';
  if (id.includes('wood') || id.includes('oak') || id.includes('pine') || id.includes('mdf'))
    return 'wood';
  return 'steel';
}

/** Speeds and feeds for a tool in a workpiece material on a machine. */
export function camSpeedsFeeds(
  toolDef: CadCamTool,
  materialId: string,
  machineDef: CadCamMachine,
): { spindleRpm: number; feedMmMin: number; plungeFeedMmMin: number } {
  const preset = CAM_CUTTING_PRESETS[camMaterialGroup(materialId)];
  const toolFactor = toolDef.material === 'hss' ? 0.35 : toolDef.material === 'ceramic' ? 1.6 : 1;
  const diameter = Math.max(toolDef.diameterMm, 0.1);
  const spindleRpm = Math.round(
    clamp(
      (preset.surfaceSpeedMMin * toolFactor * 1000) / (Math.PI * diameter),
      50,
      machineDef.maxSpindleRpm,
    ),
  );
  let feed: number;
  if (toolDef.kind === 'tap') feed = spindleRpm * (toolDef.threadPitchMm ?? 1);
  else if (toolDef.kind === 'drill' || toolDef.kind === 'boring-bar')
    feed = spindleRpm * preset.drillFeedPerRevMm * clamp(diameter / 6, 0.5, 2);
  else
    feed =
      spindleRpm * Math.max(toolDef.flutes, 1) * preset.chipLoadMm * clamp(diameter / 6, 0.4, 1.6);
  const feedMmMin = Math.round(clamp(feed, 10, machineDef.maxFeedMmMin));
  return {
    spindleRpm,
    feedMmMin,
    plungeFeedMmMin: Math.round(clamp(feedMmMin * 0.35, 5, machineDef.maxFeedMmMin)),
  };
}

export function normalizeCamTool(input: CadCamTool): CadCamTool {
  return {
    ...input,
    diameterMm: clamp(input.diameterMm, 0.1, 200),
    flutes: Math.round(clamp(input.flutes, 1, 12)),
    fluteLengthMm: clamp(input.fluteLengthMm, 0.1, 500),
    overallLengthMm: clamp(input.overallLengthMm, 1, 1000),
    holderDiameterMm: clamp(input.holderDiameterMm, 1, 300),
    holderLengthMm: clamp(input.holderLengthMm, 1, 500),
    stickOutMm: clamp(input.stickOutMm, 0.1, 500),
    toolNumber: Math.round(clamp(input.toolNumber, 0, 999)),
  };
}

export function camToolsForDesign(design: CadDesign): CadCamTool[] {
  const custom = (design.camTools ?? []).map(normalizeCamTool);
  const customIds = new Set(custom.map((entry) => entry.id));
  return [...CAM_TOOL_LIBRARY.filter((entry) => !customIds.has(entry.id)), ...custom];
}

export function exportCamTools(tools: CadCamTool[]): string {
  return JSON.stringify({ format: 'dockflow-cam-tools', version: 1, tools }, null, 2);
}

export function importCamTools(json: string): CadCamTool[] {
  const parsed = JSON.parse(json) as { tools?: CadCamTool[] | undefined } | CadCamTool[];
  const list = Array.isArray(parsed) ? parsed : (parsed.tools ?? []);
  if (!Array.isArray(list) || list.length === 0 || list.length > 500)
    throw new Error('tool file contains no tools');
  return list.map((entry) => {
    if (!entry.id || !entry.name || !entry.kind) throw new Error('tool entry missing id/name/kind');
    return normalizeCamTool(entry);
  });
}

export function applyCamTemplate(
  operation: CadCamOperation,
  template: CadCamOperationTemplate,
): CadCamOperation {
  return {
    ...operation,
    ...omitUndefined(template.params),
    id: operation.id,
    name: operation.name,
    kind: operation.kind,
    geometry: operation.geometry,
  };
}

export function resolveStockBounds(
  setup: CadCamSetup,
  modelBounds: CadCamBounds | null,
): CadCamBounds {
  const { stock } = setup;
  if (stock.kind === 'from-body' && modelBounds) {
    const [ox, oy, oz] = stock.offsetMm;
    return {
      min: [modelBounds.min[0] - ox, modelBounds.min[1] - oy, modelBounds.min[2]],
      max: [modelBounds.max[0] + ox, modelBounds.max[1] + oy, modelBounds.max[2] + oz],
    };
  }
  const origin = stock.originMm ?? [0, 0, 0];
  const size = stock.sizeMm.map((v) => clamp(v, 0.1, 10000)) as [number, number, number];
  return {
    min: [...origin] as [number, number, number],
    max: [origin[0] + size[0], origin[1] + size[1], origin[2] + size[2]],
  };
}

/** Stable hash of everything a generation depends on (stale flagging). */
export function camSetupHash(
  setup: CadCamSetup,
  tools: CadCamTool[],
  modelBounds: CadCamBounds | null,
): string {
  const used = setup.operations.map((op) => tools.find((t) => t.id === op.toolId) ?? op.toolId);
  const text = JSON.stringify({ setup: { ...setup, generatedHash: undefined }, used, modelBounds });
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
  return hash.toString(16).padStart(8, '0');
}

export function camSetupStale(
  setup: CadCamSetup,
  tools: CadCamTool[],
  modelBounds: CadCamBounds | null,
): boolean {
  return setup.generatedHash !== camSetupHash(setup, tools, modelBounds);
}

// --- geometry helpers -------------------------------------------------------

export function signedArea(points: Pt[]): number {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i]!;
    const [x2, y2] = points[(i + 1) % points.length]!;
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
}

export function ccw(points: Pt[]): Pt[] {
  return signedArea(points) < 0 ? [...points].reverse() : points;
}

export function geometryPolygon(geometry: CadCamGeometry): Pt[] | null {
  if (geometry.kind === 'rect') {
    const { x, y, width, height } = geometry;
    return ccw([
      [x, y],
      [x + width, y],
      [x + width, y + height],
      [x, y + height],
    ]);
  }
  if (geometry.kind === 'polygon') return geometry.points.length >= 3 ? ccw(geometry.points) : null;
  if (geometry.kind === 'circle') {
    const points: Pt[] = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      points.push([
        geometry.cx + Math.cos(a) * geometry.radius,
        geometry.cy + Math.sin(a) * geometry.radius,
      ]);
    }
    return points;
  }
  return null;
}

/** Offset a CCW polygon by `distance` (positive = outward). Miter joins,
 * clamped; returns null when an inset collapses the polygon. */
export function offsetPolygon(pointsIn: Pt[], distance: number): Pt[] | null {
  const points = ccw(pointsIn);
  const n = points.length;
  if (n < 3) return null;
  const lines: Array<{ nx: number; ny: number; c: number }> = [];
  for (let i = 0; i < n; i++) {
    const [x1, y1] = points[i]!;
    const [x2, y2] = points[(i + 1) % n]!;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    // Outward normal for CCW winding.
    const nx = dy / len;
    const ny = -dx / len;
    lines.push({ nx, ny, c: nx * x1 + ny * y1 + distance });
  }
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = lines[(i + n - 1) % n]!;
    const b = lines[i]!;
    const det = a.nx * b.ny - b.nx * a.ny;
    if (Math.abs(det) < 1e-9) {
      out.push([(points[i]?.[0] ?? 0) + b.nx * distance, (points[i]?.[1] ?? 0) + b.ny * distance]);
      continue;
    }
    out.push([(a.c * b.ny - b.c * a.ny) / det, (a.nx * b.c - b.nx * a.c) / det]);
  }
  if (signedArea(out) <= 1e-6) return null;
  // An inset that overshoots flips edge direction; detect via centroid test
  // on the narrowest feature: every output vertex must stay on the inner
  // side of each original edge when insetting.
  if (distance < 0) {
    for (const [px, py] of out)
      for (const line of lines)
        if (line.nx * px + line.ny * py > line.c - distance + 1e-6) return null;
  }
  return out;
}

export function pathLength(points: Pt[], closed: boolean): number {
  let total = 0;
  const count = closed ? points.length : points.length - 1;
  for (let i = 0; i < count; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return total;
}

/** Sample a polyline at arc-length positions (for tabs / trochoids). */
export function samplePath(
  points: Pt[],
  closed: boolean,
  step: number,
): Array<{ p: Pt; s: number; dir: Pt }> {
  const total = pathLength(points, closed);
  const samples: Array<{ p: Pt; s: number; dir: Pt }> = [];
  const count = closed ? points.length : points.length - 1;
  let travelled = 0;
  let nextAt = 0;
  for (let i = 0; i < count; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (seg < 1e-9) continue;
    const dir: Pt = [(b[0] - a[0]) / seg, (b[1] - a[1]) / seg];
    while (nextAt <= travelled + seg && nextAt <= total) {
      const t = (nextAt - travelled) / seg;
      samples.push({ p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], s: nextAt, dir });
      nextAt += step;
    }
    travelled += seg;
  }
  if (!closed && points.length > 0) {
    const last = points[points.length - 1]!;
    const prev = points[points.length - 2] ?? last;
    const seg = Math.hypot(last[0] - prev[0], last[1] - prev[1]) || 1;
    samples.push({
      p: last,
      s: total,
      dir: [(last[0] - prev[0]) / seg, (last[1] - prev[1]) / seg],
    });
  }
  return samples;
}

// --- toolpath generation ----------------------------------------------------

export interface GenContext {
  setup: CadCamSetup;
  stock: CadCamBounds;
  machine: CadCamMachine;
  tools: CadCamTool[];
}

export function depthPasses(topZ: number, depth: number, stepdown: number): number[] {
  const passes: number[] = [];
  const step = clamp(stepdown, 0.05, Math.max(depth, 0.05));
  for (let d = step; d < depth - 1e-9; d += step) passes.push(topZ - d);
  passes.push(topZ - depth);
  return passes.slice(0, 500);
}

export class MoveBuilder {
  moves: CadCamMove[] = [];
  constructor(
    private safeZ: number,
    private feed: number,
    private plungeFeed: number,
  ) {}
  rapid(x: number, y: number, z: number) {
    this.moves.push({ type: 'rapid', x, y, z });
  }
  feedTo(x: number, y: number, z: number, feed = this.feed) {
    this.moves.push({ type: 'feed', x, y, z, feedMmMin: feed });
  }
  plunge(x: number, y: number, z: number) {
    this.moves.push({ type: 'plunge', x, y, z, feedMmMin: this.plungeFeed });
  }
  /** Rapid above, plunge (optionally ramped along +X), ready to cut. */
  enter(x: number, y: number, z: number, rampMm = 0) {
    this.rapid(x, y, this.safeZ);
    this.rapid(x, y, z + 2);
    if (rampMm > 0.5) {
      this.feedTo(x + rampMm, y, z, this.plungeFeed);
      this.feedTo(x, y, z, this.plungeFeed);
    } else this.plunge(x, y, z);
  }
  retract() {
    const last = this.moves[this.moves.length - 1];
    if (last) this.rapid(last.x, last.y, this.safeZ);
  }
  /** Cut a closed/open path at Z, with optional tab lift + trochoid. */
  cutPath(
    points: Pt[],
    z: number,
    options: {
      closed?: boolean | undefined;
      tabs?: CadCamOperation['tabs'] | undefined;
      tabBaseZ?: number | undefined;
      trochoidMm?: number | undefined;
      enterRampMm?: number | undefined;
    } = {},
  ) {
    if (points.length === 0) return;
    const closed = options.closed ?? false;
    const needsSampling = Boolean(options.tabs?.count) || Boolean(options.trochoidMm);
    if (!needsSampling) {
      this.enter(points[0]?.[0] ?? 0, points[0]?.[1] ?? 0, z, options.enterRampMm);
      for (const [x, y] of points.slice(1)) this.feedTo(x, y, z);
      if (closed) this.feedTo(points[0]?.[0] ?? 0, points[0]?.[1] ?? 0, z);
      this.retract();
      return;
    }
    const total = pathLength(points, closed);
    const step = clamp(options.trochoidMm ? options.trochoidMm / 2 : 1, 0.25, 2);
    const samples = samplePath(points, closed, step);
    const tabCentres =
      options.tabs && options.tabs.count > 0
        ? Array.from(
            { length: options.tabs.count },
            (_, i) => ((i + 0.5) / options.tabs!.count) * total,
          )
        : [];
    let first = true;
    for (const sample of samples) {
      let zz = z;
      if (options.tabs && options.tabBaseZ !== undefined) {
        const inTab = tabCentres.some((c) => {
          const d = Math.min(Math.abs(sample.s - c), total - Math.abs(sample.s - c));
          return d <= options.tabs!.widthMm / 2;
        });
        if (inTab) zz = Math.max(z, options.tabBaseZ + options.tabs.heightMm);
      }
      let [x, y] = sample.p;
      if (options.trochoidMm) {
        const amp =
          (options.trochoidMm / 2) * Math.sin((sample.s / options.trochoidMm) * Math.PI * 2);
        x += -sample.dir[1] * amp;
        y += sample.dir[0] * amp;
      }
      if (first) {
        this.enter(x, y, zz, options.enterRampMm);
        first = false;
      } else this.feedTo(x, y, zz);
    }
    if (closed && samples.length > 0) this.feedTo(samples[0]!.p[0], samples[0]!.p[1], z);
    this.retract();
  }
}
