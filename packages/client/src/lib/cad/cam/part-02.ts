/** Part 2 of 2 — split from ../cam.ts; entry re-exports all parts. */
import type {
  CadCamBounds,
  CadCamMove,
  CadCamOperation,
  CadCamOperationResult,
  CadCamResult,
  CadCamSetup,
  CadDesign,
} from '../../cad-types';
import {
  type AdvancedCamOutput,
  generateSurfaceOperation,
  SURFACE_OPERATION_KINDS,
} from '../cam-surface';
import { TURNING_OPERATION_KINDS } from '../cam-turning';
import { generateProbeOperation } from '../generate-probe-operation';
import { generateTurningOperation } from '../generate-turning-operation';
import type { GenContext, Pt } from './part-01';
import {
  CAM_MACHINES,
  camSetupHash,
  camSpeedsFeeds,
  camToolsForDesign,
  clamp,
  depthPasses,
  geometryPolygon,
  MoveBuilder,
  offsetPolygon,
  resolveStockBounds,
} from './part-01';

export function generateOperation(ctx: GenContext, op: CadCamOperation): CadCamOperationResult {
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
        if (!start) continue;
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
            const a = line[Math.max(0, i - 1)]!;
            const b = line[Math.min(line.length - 1, i + 1)]!;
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
    const [x = 0, y = 0, z = 0] = [...axes].map((axis) => model['xyz'.indexOf(axis)] ?? 0);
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
    const a = moves[i - 1]!;
    const b = moves[i]!;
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
