import type {
  CadCamBounds,
  CadCamGeometry,
  CadCamMachine,
  CadCamMove,
  CadCamOperation,
  CadCamOperationResult,
  CadCamOperationTemplate,
  CadCamResult,
  CadCamSetup,
  CadCamTool,
  CadDesign,
} from '../cad-types';
import {
  type AdvancedCamOutput,
  generateSurfaceOperation,
  SURFACE_OPERATION_KINDS,
} from './cam-surface';
import {
  generateProbeOperation,
  generateTurningOperation,
  TURNING_OPERATION_KINDS,
} from './cam-turning';

/**
 * CAM engine (Fusion parity §13, slice 12): manufacturing setups with
 * stock/WCS/machine/fixture/avoid surfaces, a tool library with
 * geometry/flutes/material/holder/stick-out, cutting-data presets per
 * tool × workpiece material, operation templates, and server-side 2D
 * toolpath generation (face, adaptive clearing, pocket, contour with
 * compensation/leads/tabs, slot, thread milling, bore, engrave, trace,
 * chamfer, drilling cycles incl. tapping). Moves are emitted in work
 * coordinates; the same generation serves the panel and agents via
 * `cad.cam*` MCP tools. Pure and deterministic. Units: mm, mm/min, rpm.
 */

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(v) ? v : min));
type Pt = [number, number];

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

function tool(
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

export const CAM_MACHINES: CadCamMachine[] = [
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

function machine(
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
export const CAM_CUTTING_PRESETS: Record<
  string,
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

export function camMaterialGroup(materialId: string): string {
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
    ...template.params,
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

function signedArea(points: Pt[]): number {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
}

function ccw(points: Pt[]): Pt[] {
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
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % n];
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
    const a = lines[(i + n - 1) % n];
    const b = lines[i];
    const det = a.nx * b.ny - b.nx * a.ny;
    if (Math.abs(det) < 1e-9) {
      out.push([points[i][0] + b.nx * distance, points[i][1] + b.ny * distance]);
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

function pathLength(points: Pt[], closed: boolean): number {
  let total = 0;
  const count = closed ? points.length : points.length - 1;
  for (let i = 0; i < count; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return total;
}

/** Sample a polyline at arc-length positions (for tabs / trochoids). */
function samplePath(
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
    const a = points[i];
    const b = points[(i + 1) % points.length];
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
    const last = points[points.length - 1];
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

interface GenContext {
  setup: CadCamSetup;
  stock: CadCamBounds;
  machine: CadCamMachine;
  tools: CadCamTool[];
}

function depthPasses(topZ: number, depth: number, stepdown: number): number[] {
  const passes: number[] = [];
  const step = clamp(stepdown, 0.05, Math.max(depth, 0.05));
  for (let d = step; d < depth - 1e-9; d += step) passes.push(topZ - d);
  passes.push(topZ - depth);
  return passes.slice(0, 500);
}

class MoveBuilder {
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
      this.enter(points[0][0], points[0][1], z, options.enterRampMm);
      for (const [x, y] of points.slice(1)) this.feedTo(x, y, z);
      if (closed) this.feedTo(points[0][0], points[0][1], z);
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
    if (closed && samples.length > 0) this.feedTo(samples[0].p[0], samples[0].p[1], z);
    this.retract();
  }
}

function generateOperation(ctx: GenContext, op: CadCamOperation): CadCamOperationResult {
  const warnings: string[] = [];
  const toolDef = ctx.tools.find((t) => t.id === op.toolId) ?? ctx.tools[0];
  if (!toolDef) throw new Error(`operation ${op.name}: no tools available`);
  if (toolDef.id !== op.toolId)
    warnings.push(`tool ${op.toolId} not in library, used ${toolDef.name}`);
  const speeds = camSpeedsFeeds(toolDef, ctx.setup.materialId, ctx.machine);
  const feed = Math.round(clamp(op.feedMmMin ?? speeds.feedMmMin, 1, ctx.machine.maxFeedMmMin));
  const plungeFeed = Math.round(
    clamp(op.plungeFeedMmMin ?? speeds.plungeFeedMmMin, 1, ctx.machine.maxFeedMmMin),
  );
  const spindle = Math.round(
    clamp(
      op.spindleRpm ?? speeds.spindleRpm,
      10,
      Math.min(
        ctx.machine.maxSpindleRpm,
        ctx.setup.lathe?.maxSpindleRpm ?? ctx.machine.maxSpindleRpm,
      ),
    ),
  );
  const topZ = op.topZMm ?? ctx.stock.max[2];
  const safeZ = topZ + clamp(op.safeZMm ?? 5, 0.5, 200);
  const depth = clamp(op.depthMm, 0.01, 1000);
  const stepdown = op.stepdownMm ?? Math.min(depth, toolDef.diameterMm * 0.5);
  const stepover = clamp(op.stepoverFraction ?? 0.45, 0.05, 0.95) * toolDef.diameterMm;
  const radius = toolDef.diameterMm / 2;
  const leave = op.stockToLeaveMm ?? 0;
  const builder = new MoveBuilder(safeZ, feed, plungeFeed);
  const passes = depthPasses(topZ, depth, stepdown);
  const rampMm = op.rampAngleDeg
    ? clamp(stepdown / Math.tan((clamp(op.rampAngleDeg, 1, 45) * Math.PI) / 180), 0, 50)
    : 0;
  let drill: CadCamOperationResult['drill'];

  const polygon = geometryPolygon(op.geometry);
  let advanced: AdvancedCamOutput | null = null;
  if (
    SURFACE_OPERATION_KINDS.has(op.kind) ||
    TURNING_OPERATION_KINDS.has(op.kind) ||
    op.kind === 'probe'
  ) {
    const advCtx = {
      setup: ctx.setup,
      stock: ctx.stock,
      machineAxes: ctx.machine.axes,
      tool: toolDef,
      topZ,
      depth,
      stepover,
      stepdown,
      feed,
      plungeFeed,
      safeZ,
      leave,
    };
    advanced = SURFACE_OPERATION_KINDS.has(op.kind)
      ? generateSurfaceOperation(op, advCtx)
      : op.kind === 'probe'
        ? generateProbeOperation(op, advCtx)
        : generateTurningOperation(op, advCtx);
    builder.moves.push(...advanced.moves);
    warnings.push(...advanced.warnings);
  }

  switch (op.kind) {
    case 'face': {
      const bounds = polygon
        ? {
            minX: Math.min(...polygon.map((p) => p[0])),
            maxX: Math.max(...polygon.map((p) => p[0])),
            minY: Math.min(...polygon.map((p) => p[1])),
            maxY: Math.max(...polygon.map((p) => p[1])),
          }
        : {
            minX: ctx.stock.min[0],
            maxX: ctx.stock.max[0],
            minY: ctx.stock.min[1],
            maxY: ctx.stock.max[1],
          };
      for (const z of passes) {
        let row = 0;
        for (
          let y = bounds.minY + radius * 0.5;
          y <= bounds.maxY - radius * 0.2;
          y += stepover * 1.6, row++
        ) {
          // One-direction (climb) rows with rapid return.
          builder.enter(bounds.minX - radius * 0.5, y, z);
          builder.feedTo(bounds.maxX + radius * 0.5, y, z);
          builder.retract();
          if (row > 2000) break;
        }
      }
      break;
    }
    case 'pocket':
    case 'adaptive-clearing': {
      if (!polygon) {
        warnings.push('pocket needs rect/circle/polygon geometry');
        break;
      }
      const rings: Pt[][] = [];
      for (let inset = radius + leave; ; inset += stepover) {
        const ring = offsetPolygon(polygon, -inset);
        if (!ring) break;
        rings.push(ring);
        if (rings.length > 200) break;
      }
      if (rings.length === 0) warnings.push('tool does not fit inside the pocket');
      const trochoid = op.kind === 'adaptive-clearing' ? stepover : undefined;
      for (const z of passes) {
        // Rough from the inside out, finish on the wall ring last.
        for (const ring of [...rings].reverse())
          builder.cutPath(ring, z, { closed: true, trochoidMm: trochoid, enterRampMm: rampMm });
        for (let i = 0; i < (op.finishingPasses ?? 0); i++)
          if (rings[0]) builder.cutPath(rings[0], z, { closed: true });
      }
      break;
    }
    case 'contour':
    case 'chamfer': {
      if (!polygon) {
        warnings.push('contour needs rect/circle/polygon geometry');
        break;
      }
      const compensation = op.compensation ?? 'computer';
      const offset =
        op.kind === 'chamfer'
          ? radius - depth * Math.tan(((toolDef.angleDeg ?? 90) / 2) * (Math.PI / 180)) + leave
          : compensation === 'computer'
            ? radius + leave
            : leave;
      const path = offsetPolygon(polygon, offset);
      if (!path) {
        warnings.push('contour offset collapsed');
        break;
      }
      for (const z of passes) {
        const lead = op.leadInMm ?? 0;
        const start = path[0];
        if (lead > 0) {
          builder.enter(start[0] - lead, start[1], z);
          builder.feedTo(start[0], start[1], z);
          for (const [x, y] of path.slice(1)) builder.feedTo(x, y, z);
          builder.feedTo(start[0], start[1], z);
          builder.feedTo(start[0] - (op.leadOutMm ?? lead), start[1], z);
          builder.retract();
        } else {
          builder.cutPath(path, z, {
            closed: true,
            tabs: z === passes[passes.length - 1] ? op.tabs : undefined,
            tabBaseZ: topZ - depth,
          });
        }
      }
      break;
    }
    case 'slot': {
      const line =
        op.geometry.kind === 'polyline'
          ? op.geometry.points
          : op.geometry.kind === 'rect'
            ? ([
                [op.geometry.x, op.geometry.y + op.geometry.height / 2],
                [op.geometry.x + op.geometry.width, op.geometry.y + op.geometry.height / 2],
              ] as Pt[])
            : null;
      if (!line || line.length < 2) {
        warnings.push('slot needs a polyline or rect geometry');
        break;
      }
      const width = op.geometry.kind === 'rect' ? op.geometry.height : toolDef.diameterMm;
      const offsets: number[] = [];
      const half = Math.max(0, width / 2 - radius);
      for (let o = -half; o <= half + 1e-9; o += stepover) offsets.push(o);
      if (offsets.length === 0) offsets.push(0);
      for (const z of passes)
        for (const offset of offsets) {
          const shifted = line.map(([x, y], i) => {
            const a = line[Math.max(0, i - 1)];
            const b = line[Math.min(line.length - 1, i + 1)];
            const dx = b[0] - a[0];
            const dy = b[1] - a[1];
            const len = Math.hypot(dx, dy) || 1;
            return [x + (-dy / len) * offset, y + (dx / len) * offset] as Pt;
          });
          builder.cutPath(shifted, z, { enterRampMm: rampMm });
        }
      break;
    }
    case 'bore':
    case 'thread-mill': {
      if (op.geometry.kind !== 'circle') {
        warnings.push(`${op.kind} needs circle geometry`);
        break;
      }
      const { cx, cy } = op.geometry;
      const orbit =
        op.kind === 'thread-mill' && op.threadSide === 'external'
          ? op.geometry.radius + radius + leave
          : Math.max(0.1, op.geometry.radius - radius - leave);
      const pitch =
        op.kind === 'thread-mill'
          ? clamp(op.pitchMm ?? toolDef.threadPitchMm ?? 1, 0.1, 10)
          : stepdown;
      const turns = Math.max(1, Math.ceil(depth / pitch));
      const stepsPerTurn = 36;
      builder.enter(cx + orbit, cy, topZ + 1);
      for (let i = 0; i <= turns * stepsPerTurn; i++) {
        const a = (i / stepsPerTurn) * Math.PI * 2;
        const z = Math.max(topZ - depth, topZ + 1 - (i / stepsPerTurn) * pitch - 1 + pitch * 0);
        builder.feedTo(cx + Math.cos(a) * orbit, cy + Math.sin(a) * orbit, Math.min(z, topZ));
      }
      // Spring pass at full depth.
      for (let i = 0; i <= stepsPerTurn; i++) {
        const a = (i / stepsPerTurn) * Math.PI * 2;
        builder.feedTo(cx + Math.cos(a) * orbit, cy + Math.sin(a) * orbit, topZ - depth);
      }
      builder.feedTo(cx, cy, topZ - depth);
      builder.retract();
      break;
    }
    case 'engrave':
    case 'trace': {
      const line =
        op.geometry.kind === 'polyline'
          ? op.geometry.points
          : polygon
            ? polygon
            : op.geometry.kind === 'points'
              ? op.geometry.points
              : null;
      if (!line || line.length < 2) {
        warnings.push(`${op.kind} needs polyline geometry`);
        break;
      }
      for (const z of passes)
        builder.cutPath(line, z, {
          closed: op.geometry.kind === 'polyline' ? op.geometry.closed : Boolean(polygon),
        });
      break;
    }
    case 'drill': {
      const points: Pt[] =
        op.geometry.kind === 'points'
          ? op.geometry.points
          : op.geometry.kind === 'circle'
            ? [[op.geometry.cx, op.geometry.cy]]
            : op.geometry.kind === 'rect'
              ? [[op.geometry.x + op.geometry.width / 2, op.geometry.y + op.geometry.height / 2]]
              : [];
      if (points.length === 0) {
        warnings.push('drill needs points geometry');
        break;
      }
      const cycle = op.drillCycle ?? 'drill';
      const retractZ = topZ + 2;
      const bottomZ = topZ - depth;
      drill = {
        cycle,
        points,
        depthZMm: bottomZ,
        retractZMm: retractZ,
        peckMm: op.peckMm ?? Math.max(1, toolDef.diameterMm),
        pitchMm: op.pitchMm ?? toolDef.threadPitchMm,
      };
      for (const [x, y] of points) {
        builder.rapid(x, y, safeZ);
        builder.rapid(x, y, retractZ);
        if (cycle === 'peck' || cycle === 'chip-break') {
          const peck = drill.peckMm ?? 2;
          for (let z = topZ - peck; ; z -= peck) {
            const target = Math.max(z, bottomZ);
            builder.plunge(x, y, target);
            builder.rapid(x, y, cycle === 'peck' ? retractZ : Math.min(retractZ, target + 1));
            if (target <= bottomZ + 1e-9) break;
          }
        } else if (cycle === 'tap') {
          builder.moves.push({ type: 'plunge', x, y, z: bottomZ, feedMmMin: feed });
          builder.moves.push({ type: 'feed', x, y, z: retractZ, feedMmMin: feed });
        } else {
          builder.plunge(x, y, bottomZ);
          if (cycle === 'counterbore') {
            builder.feedTo(x + radius * 0.5, y, bottomZ);
            builder.feedTo(x, y, bottomZ);
          }
          builder.rapid(x, y, retractZ);
        }
      }
      builder.retract();
      break;
    }
    default:
      // 3D surface / turning / probing kinds generated above.
      break;
  }

  const isTurning = TURNING_OPERATION_KINDS.has(op.kind);
  // Avoid surfaces + travel limits are reported, never silently cut.
  for (const bounds of isTurning ? [] : (ctx.setup.avoidBounds ?? [])) {
    const hits = builder.moves.filter(
      (m) =>
        m.type !== 'rapid' &&
        m.x >= bounds.min[0] &&
        m.x <= bounds.max[0] &&
        m.y >= bounds.min[1] &&
        m.y <= bounds.max[1] &&
        m.z < bounds.max[2],
    ).length;
    if (hits > 0) warnings.push(`${hits} cutting moves enter an avoid surface`);
  }
  const overTravel =
    !isTurning &&
    builder.moves.some(
      (m) =>
        Math.abs(m.x - ctx.setup.wcs.originMm[0]) > ctx.machine.travelMm[0] ||
        Math.abs(m.y - ctx.setup.wcs.originMm[1]) > ctx.machine.travelMm[1],
    );
  if (overTravel) warnings.push('toolpath exceeds machine travel');
  if (!isTurning && op.kind !== 'probe' && depth > toolDef.fluteLengthMm)
    warnings.push(`depth ${depth}mm exceeds flute length ${toolDef.fluteLengthMm}mm`);
  if (!isTurning && op.kind !== 'probe' && depth > toolDef.stickOutMm)
    warnings.push(
      `depth ${depth}mm exceeds stick-out ${toolDef.stickOutMm}mm (holder collision risk)`,
    );

  // Transform model coords into work coordinates.
  const axes =
    /^[xyz]{3}$/.test(ctx.setup.wcs.axes) && new Set(ctx.setup.wcs.axes).size === 3
      ? ctx.setup.wcs.axes
      : 'xyz';
  const origin = ctx.setup.wcs.originMm;
  const toWcs = (m: CadCamMove): CadCamMove => {
    const model = [m.x - origin[0], m.y - origin[1], m.z - origin[2]];
    const [x, y, z] = [...axes].map((axis) => model['xyz'.indexOf(axis)]);
    return { ...m, x, y, z };
  };
  const moves = isTurning ? builder.moves : builder.moves.map(toWcs);
  if (drill) {
    drill = {
      ...drill,
      points: drill.points.map(([x, y]) => {
        const moved = toWcs({ type: 'rapid', x, y, z: topZ });
        return [moved.x, moved.y] as Pt;
      }),
      depthZMm: toWcs({ type: 'rapid', x: origin[0], y: origin[1], z: drill.depthZMm }).z,
      retractZMm: toWcs({ type: 'rapid', x: origin[0], y: origin[1], z: drill.retractZMm }).z,
    };
  }

  let cutting = 0;
  let rapid = 0;
  let seconds = 0;
  for (let i = 1; i < moves.length; i++) {
    const a = moves[i - 1];
    const b = moves[i];
    const dist = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (b.type === 'rapid') {
      rapid += dist;
      seconds += (dist / ctx.machine.maxFeedMmMin) * 60;
    } else {
      cutting += dist;
      seconds += (dist / Math.max(b.feedMmMin ?? feed, 1)) * 60;
    }
  }

  return {
    operationId: op.id,
    name: op.name,
    kind: op.kind,
    toolId: toolDef.id,
    toolName: toolDef.name,
    toolNumber: toolDef.toolNumber,
    spindleRpm: spindle,
    feedMmMin: feed,
    plungeFeedMmMin: plungeFeed,
    moves,
    cuttingDistanceMm: cutting,
    rapidDistanceMm: rapid,
    timeSeconds: seconds,
    warnings,
    drill,
    metrics: advanced?.metrics,
    orientation: advanced?.orientation,
    turning: advanced?.turning,
    probe: advanced?.probe,
  };
}

export function generateCamToolpaths(input: {
  design: CadDesign;
  setup: CadCamSetup;
  modelBounds: CadCamBounds | null;
}): CadCamResult {
  const tools = camToolsForDesign(input.design);
  const machineDef =
    CAM_MACHINES.find((entry) => entry.id === input.setup.machineId) ?? CAM_MACHINES[0];
  const stock = resolveStockBounds(input.setup, input.modelBounds);
  const ctx: GenContext = { setup: input.setup, stock, machine: machineDef, tools };
  const operations = input.setup.operations
    .filter((op) => !op.suppressed)
    .map((op) => generateOperation(ctx, op));
  let toolChanges = 0;
  let previousTool: string | null = null;
  for (const op of operations) {
    if (op.toolId !== previousTool) toolChanges++;
    previousTool = op.toolId;
  }
  const warnings = operations.flatMap((op) => op.warnings.map((w) => `${op.name}: ${w}`));
  if (operations.length === 0) warnings.push('setup has no active operations');
  return {
    setupId: input.setup.id,
    setupName: input.setup.name,
    hash: camSetupHash(input.setup, tools, input.modelBounds),
    stockBounds: stock,
    operations,
    totalTimeSeconds: operations.reduce((sum, op) => sum + op.timeSeconds, 0) + toolChanges * 8,
    toolChanges,
    warnings,
  };
}
