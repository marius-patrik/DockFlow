/** Part 2 of 2 — split from ../cam-surface.ts; entry re-exports all parts. */
import type { CadCamOperation } from '../../cad-types';
import type { AdvancedCamContext, AdvancedCamOutput, Pt } from './part-01';
import {
  axisAngles,
  boundaryPolygon,
  CamSurfaceModel,
  chainSegments,
  clamp,
  contourSegments,
  pointInPolygon,
  SurfaceMoves,
} from './part-01';

export function generateSurfaceOperation(
  op: CadCamOperation,
  ctx: AdvancedCamContext,
): AdvancedCamOutput {
  const warnings: string[] = [];
  const metrics: Record<string, number> = {};
  const surface = new CamSurfaceModel(op, ctx);
  const polygon = boundaryPolygon(op.geometry, ctx.stock);
  const builder = new SurfaceMoves(ctx, surface, polygon);
  const b = surface.bounds;
  const width = Math.max(b.maxX - b.minX, 0.1);
  const height = Math.max(b.maxY - b.minY, 0.1);
  const centre: Pt = [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2];
  const stepover = Math.max(ctx.stepover, Math.max(width, height) / 160, 0.1);
  const angle = op.angleDeg ?? 0;
  const slopeLimit = clamp(op.slopeThresholdDeg ?? 35, 1, 89);
  let orientation: AdvancedCamOutput['orientation'];

  const layers = (): number[] => {
    const levels: number[] = [];
    for (let z = ctx.topZ - ctx.stepdown; z > surface.baseZ + 1e-6; z -= ctx.stepdown)
      levels.push(z);
    levels.push(surface.baseZ);
    return levels.slice(0, 200);
  };

  switch (op.kind) {
    case 'adaptive-3d': {
      // Rest machining: only material the previous operations left
      // (above the surface, below the rest stock top) is cleared.
      const restTop = op.restStockTopMm ?? ctx.topZ;
      let total = 0;
      let rest = 0;
      for (const level of layers()) {
        if (level > restTop + 1e-6) continue;
        const stats = builder.rows(
          angle,
          stepover,
          (x, y) => {
            total++;
            const remaining = restTop - (surface.height(x, y) + ctx.leave);
            if (remaining > 0.05) rest++;
            return surface.height(x, y) + ctx.leave < level + ctx.stepdown && remaining > 0.05;
          },
          (x, y) => Math.max(level, surface.tipZ(x, y, ctx.tool, ctx.leave)),
        );
        metrics.samples = (metrics.samples ?? 0) + stats.samples;
      }
      metrics.restFraction = total > 0 ? rest / total : 0;
      if (metrics.restFraction === 0)
        warnings.push('rest machining found no remaining stock above the surface');
      break;
    }
    case 'horizontal-clearing': {
      for (const level of layers())
        builder.rows(
          angle,
          stepover,
          (x, y) => surface.height(x, y) + ctx.leave <= level + 1e-6,
          () => level,
        );
      metrics.levels = layers().length;
      break;
    }
    case 'parallel-finishing': {
      const stats = builder.rows(angle, stepover, () => true);
      metrics.coverage = stats.samples > 0 ? stats.accepted / stats.samples : 0;
      break;
    }
    case 'contour-finishing':
    case 'steep-shallow': {
      const cell = Math.max(stepover, Math.max(width, height) / 140);
      let chains = 0;
      for (const level of layers()) {
        const segments = contourSegments(surface, polygon, level, cell).filter(([p, q]) => {
          if (op.kind !== 'steep-shallow') return true;
          return surface.slopeDeg((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) > slopeLimit;
        });
        for (const chain of chainSegments(segments, cell * 1.5)) {
          builder.path(chain.map(([x, y]) => ({ x, y, z: level + ctx.leave })));
          chains++;
        }
      }
      metrics.contourChains = chains;
      if (op.kind === 'steep-shallow') {
        const stats = builder.rows(angle, stepover, (x, y) => surface.slopeDeg(x, y) <= slopeLimit);
        metrics.shallowFraction = stats.samples > 0 ? stats.accepted / stats.samples : 0;
        metrics.steepFraction = 1 - metrics.shallowFraction;
      }
      break;
    }
    case 'scallop-finishing': {
      const scallop = clamp(op.scallopHeightMm ?? 0.01, 0.001, 1);
      const radius = Math.max(ctx.tool.diameterMm / 2, 0.1);
      // Constant-cusp stepover: s = sqrt(8·R·h), capped by the op stepover.
      const step = clamp(Math.sqrt(8 * radius * scallop), 0.05, stepover);
      metrics.scallopStepMm = step;
      const maxR = Math.hypot(width, height) / 2;
      for (let r = step; r <= maxR; r += step) {
        const count = Math.max(12, Math.ceil((2 * Math.PI * r) / Math.max(step, 0.5)));
        const points = Array.from({ length: count }, (_, i) => {
          const a = (i / count) * Math.PI * 2;
          return {
            x: centre[0] + (Math.cos(a) * r * width) / Math.max(width, height),
            y: centre[1] + (Math.sin(a) * r * height) / Math.max(width, height),
          };
        });
        builder.path(points, { closed: true });
      }
      break;
    }
    case 'pencil-finishing': {
      // Valley/corner lines: strongly negative Laplacian samples,
      // chained nearest-neighbour into one cleanup path.
      const cell = Math.max(stepover / 2, Math.max(width, height) / 120, 0.2);
      const valleys: Pt[] = [];
      let maxCurvature = 0;
      for (let y = b.minY + cell; y < b.maxY; y += cell)
        for (let x = b.minX + cell; x < b.maxX; x += cell) {
          if (!pointInPolygon(x, y, polygon)) continue;
          const lap =
            surface.height(x + cell, y) +
            surface.height(x - cell, y) +
            surface.height(x, y + cell) +
            surface.height(x, y - cell) -
            4 * surface.height(x, y);
          maxCurvature = Math.max(maxCurvature, Math.abs(lap));
          if (lap > 0.02 * Math.max(ctx.depth, 1)) valleys.push([x, y]); // concave-up valley/corner
        }
      metrics.valleyPoints = valleys.length;
      metrics.maxCurvature = maxCurvature;
      if (valleys.length === 0) {
        warnings.push('pencil finishing found no valley/corner lines on this surface');
        break;
      }
      const remaining = [...valleys];
      const path: Pt[] = [remaining.shift()!];
      while (remaining.length > 0) {
        const last = path[path.length - 1]!;
        let best = 0;
        let bestDist = Number.POSITIVE_INFINITY;
        remaining.forEach((point, i) => {
          const d = Math.hypot(point[0] - last[0], point[1] - last[1]);
          if (d < bestDist) {
            bestDist = d;
            best = i;
          }
        });
        // Jump (retract) between disconnected valley clusters.
        if (bestDist > cell * 4) {
          builder.path(path.map(([x, y]) => ({ x, y })));
          path.length = 0;
        }
        path.push(remaining.splice(best, 1)[0]!);
      }
      if (path.length > 1) builder.path(path.map(([x, y]) => ({ x, y })));
      break;
    }
    case 'radial-finishing': {
      const maxR = Math.hypot(width, height) / 2;
      const rayCount = Math.max(8, Math.ceil((2 * Math.PI * maxR) / stepover));
      metrics.rays = rayCount;
      for (let i = 0; i < rayCount; i++) {
        const a = (i / rayCount) * Math.PI * 2;
        const points: Array<{ x: number; y: number }> = [];
        const steps = Math.max(4, Math.ceil(maxR / (stepover / 2)));
        for (let s = 0; s <= steps; s++) {
          const r = (s / steps) * maxR;
          const rr = i % 2 === 0 ? r : maxR - r;
          points.push({
            x: centre[0] + (Math.cos(a) * rr * width) / Math.max(width, height),
            y: centre[1] + (Math.sin(a) * rr * height) / Math.max(width, height),
          });
        }
        builder.path(points);
      }
      break;
    }
    case 'spiral-finishing':
    case 'morphed-spiral': {
      const maxR = Math.hypot(width, height) / 2;
      const turns = Math.max(1, Math.ceil(maxR / stepover));
      metrics.turns = turns;
      const points: Array<{ x: number; y: number }> = [];
      const totalSteps = Math.min(20000, turns * 180);
      for (let i = 0; i <= totalSteps; i++) {
        const t = i / totalSteps;
        const a = t * turns * Math.PI * 2;
        if (op.kind === 'spiral-finishing') {
          const r = t * maxR;
          points.push({
            x: centre[0] + (Math.cos(a) * r * width) / Math.max(width, height),
            y: centre[1] + (Math.sin(a) * r * height) / Math.max(width, height),
          });
        } else {
          // Morph: interpolate the boundary polygon toward the centre
          // as the angle advances (guide-curve following spiral).
          const scale = 1 - t * 0.98;
          const boundary = boundaryPointAtAngle(polygon, centre, a);
          points.push({
            x: centre[0] + (boundary[0] - centre[0]) * scale,
            y: centre[1] + (boundary[1] - centre[1]) * scale,
          });
        }
      }
      builder.path(points);
      break;
    }
    case 'flow-finishing': {
      const guide: Pt[] =
        op.geometry.kind === 'polyline'
          ? op.geometry.points
          : [
              [b.minX, centre[1]],
              [b.maxX, centre[1]],
            ];
      const flowWidth = clamp(op.flowWidthMm ?? height, stepover, Math.max(width, height) * 2);
      const offsets: number[] = [];
      for (let o = -flowWidth / 2; o <= flowWidth / 2 + 1e-9; o += stepover) offsets.push(o);
      metrics.flowPasses = offsets.length;
      for (const offset of offsets) {
        const points = guide.map(([x, y], i) => {
          const prev = guide[Math.max(0, i - 1)]!;
          const next = guide[Math.min(guide.length - 1, i + 1)]!;
          const dx = next[0] - prev[0];
          const dy = next[1] - prev[1];
          const len = Math.hypot(dx, dy) || 1;
          return { x: x + (-dy / len) * offset, y: y + (dx / len) * offset };
        });
        // Densify along the guide so Z follows the surface.
        builder.path(densify(points, stepover / 2));
      }
      break;
    }
    case 'flat-finishing': {
      const flatLimit = clamp(op.slopeThresholdDeg ?? 2, 0.1, 45);
      // Grid detection first (small flats fall between scan rows),
      // then finish each flat row of cells.
      const cell = Math.max(stepover / 2, Math.max(width, height) / 160, 0.2);
      let samples = 0;
      let flatCells = 0;
      for (let y = b.minY + cell / 2; y < b.maxY; y += cell) {
        const rowPoints: Array<{ x: number; y: number }> = [];
        for (let x = b.minX + cell / 2; x < b.maxX; x += cell) {
          if (!pointInPolygon(x, y, polygon)) continue;
          samples++;
          if (surface.slopeDeg(x, y) <= flatLimit) {
            flatCells++;
            rowPoints.push({ x, y });
          }
        }
        if (rowPoints.length > 1) builder.path(rowPoints);
        else if (rowPoints.length === 1)
          builder.path([
            rowPoints[0]!,
            { x: (rowPoints[0]?.x ?? 0) + cell, y: rowPoints[0]?.y ?? 0 },
          ]);
      }
      metrics.flatFraction = samples > 0 ? flatCells / samples : 0;
      if (flatCells === 0) warnings.push('flat-area detection found no flat regions');
      break;
    }
    case 'indexed-3plus2': {
      const tilt = clamp(op.workPlane?.tiltDeg ?? 30, -120, 120);
      const rotate = clamp(op.workPlane?.rotateDeg ?? 0, -180, 180);
      orientation = { aDeg: tilt, bDeg: rotate };
      if (ctx.machineAxes < 4)
        warnings.push(
          '3+2 indexed machining needs a 4/5-axis machine; toolpath is positional only',
        );
      builder.rows(angle, stepover, () => true);
      // Rotate the finished path into the indexed work plane about the
      // boundary centre (Z-rotation then X-tilt).
      const rz = (rotate * Math.PI) / 180;
      const rx = (tilt * Math.PI) / 180;
      const baseZ = surface.baseZ;
      for (const move of builder.moves) {
        const x0 = move.x - centre[0];
        const y0 = move.y - centre[1];
        const z0 = move.z - baseZ;
        const x1 = x0 * Math.cos(rz) - y0 * Math.sin(rz);
        const y1 = x0 * Math.sin(rz) + y0 * Math.cos(rz);
        move.x = centre[0] + x1;
        move.y = centre[1] + y1 * Math.cos(rx) - z0 * Math.sin(rx);
        move.z = baseZ + y1 * Math.sin(rx) + z0 * Math.cos(rx);
        move.aDeg = tilt;
        move.bDeg = rotate;
        move.toolAxis = [0, -Math.sin(rx), Math.cos(rx)];
      }
      break;
    }
    case 'swarf': {
      // Side milling a ruled wall: tool flank along the ruling between
      // the top profile and the (inset) bottom profile.
      if (ctx.machineAxes < 5) warnings.push('swarf needs a 5-axis machine for full flank contact');
      const top = densify(
        polygon.map(([x, y]) => ({ x, y })),
        stepover,
      );
      const inset = clamp(
        ctx.depth * Math.tan(((op.toolAxisTiltDeg ?? 10) * Math.PI) / 180),
        0,
        Math.min(width, height) / 3,
      );
      const points = top.map((point) => {
        const toCentre: Pt = [centre[0] - point.x, centre[1] - point.y];
        const len = Math.hypot(...toCentre) || 1;
        const bottom: Pt = [
          point.x + (toCentre[0] / len) * inset,
          point.y + (toCentre[1] / len) * inset,
        ];
        const axisRaw: [number, number, number] = [
          point.x - bottom[0],
          point.y - bottom[1],
          ctx.depth,
        ];
        const axisLen = Math.hypot(...axisRaw) || 1;
        const axis = axisRaw.map((v) => v / axisLen) as [number, number, number];
        const angles = axisAngles(axis);
        return {
          x: bottom[0],
          y: bottom[1],
          z: surface.baseZ + ctx.leave,
          extra: { toolAxis: axis, aDeg: angles.aDeg, bDeg: angles.bDeg },
        };
      });
      builder.path(points, { closed: true });
      metrics.rulingTiltDeg = op.toolAxisTiltDeg ?? 10;
      break;
    }
    case 'multi-axis-contour': {
      if (ctx.machineAxes < 5)
        warnings.push('simultaneous multi-axis contour needs a 5-axis machine');
      const maxTilt = clamp(op.maxToolAxisDeg ?? 45, 0, 90);
      const preferred = clamp(op.toolAxisTiltDeg ?? maxTilt, 0, maxTilt);
      let clamped = 0;
      let holderRisk = 0;
      const cell = Math.max(stepover, Math.max(width, height) / 140);
      for (const level of layers()) {
        for (const chain of chainSegments(
          contourSegments(surface, polygon, level, cell),
          cell * 1.5,
        )) {
          builder.path(
            chain.map(([x, y]) => {
              const normal = surface.normal(x, y);
              // Blend vertical toward the surface normal up to the
              // preferred tilt, hard-clamped at the axis limit.
              const tiltRad = (preferred * Math.PI) / 180;
              const axisRaw: [number, number, number] = [
                normal[0] * Math.sin(tiltRad),
                normal[1] * Math.sin(tiltRad),
                Math.cos(tiltRad),
              ];
              const len = Math.hypot(...axisRaw) || 1;
              let axis = axisRaw.map((v) => v / len) as [number, number, number];
              const tiltDeg = (Math.acos(clamp(axis[2], -1, 1)) * 180) / Math.PI;
              if (tiltDeg > maxTilt) {
                clamped++;
                const scale =
                  Math.sin((maxTilt * Math.PI) / 180) /
                  Math.max(Math.hypot(axis[0], axis[1]), 1e-9);
                axis = [axis[0] * scale, axis[1] * scale, Math.cos((maxTilt * Math.PI) / 180)];
              }
              // Holder avoidance: holder disc at stick-out along the
              // axis must clear the surface beside the contact point.
              const holderCentre: Pt = [
                x + axis[0] * ctx.tool.stickOutMm,
                y + axis[1] * ctx.tool.stickOutMm,
              ];
              const holderBottomZ = level + axis[2] * ctx.tool.stickOutMm;
              if (
                pointInPolygon(holderCentre[0], holderCentre[1], polygon) &&
                surface.height(holderCentre[0], holderCentre[1]) > holderBottomZ
              )
                holderRisk++;
              const angles = axisAngles(axis);
              return {
                x,
                y,
                z: level + ctx.leave,
                extra: { toolAxis: axis, aDeg: angles.aDeg, bDeg: angles.bDeg },
              };
            }),
          );
        }
      }
      metrics.axisClampedPoints = clamped;
      metrics.holderRiskPoints = holderRisk;
      if (holderRisk > 0)
        warnings.push(`${holderRisk} points risk holder collision at the current stick-out/tilt`);
      break;
    }
    default:
      warnings.push(`surface strategy ${op.kind} is not implemented`);
  }

  if (builder.moves.length === 0) warnings.push('strategy produced no cutting moves');
  metrics.moves = builder.moves.length;
  return { moves: builder.moves, warnings, metrics, orientation };
}

export function boundaryPointAtAngle(polygon: Pt[], centre: Pt, angle: number): Pt {
  const dir: Pt = [Math.cos(angle), Math.sin(angle)];
  let best: Pt = [centre[0] + dir[0], centre[1] + dir[1]];
  let bestT = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    const edge: Pt = [b[0] - a[0], b[1] - a[1]];
    const det = dir[0] * edge[1] - dir[1] * edge[0];
    if (Math.abs(det) < 1e-12) continue;
    const rel: Pt = [a[0] - centre[0], a[1] - centre[1]];
    const t = (rel[0] * edge[1] - rel[1] * edge[0]) / det;
    const u = (rel[0] * dir[1] - rel[1] * dir[0]) / det;
    if (t > bestT && u >= 0 && u <= 1) {
      bestT = t;
      best = [centre[0] + dir[0] * t, centre[1] + dir[1] * t];
    }
  }
  return best;
}

export function densify<T extends { x: number; y: number }>(points: T[], step: number): T[] {
  if (points.length < 2) return points;
  const out: T[] = [points[0]!];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const count = Math.max(1, Math.ceil(dist / Math.max(step, 0.1)));
    for (let s = 1; s <= count; s++)
      out.push({ ...b, x: a.x + ((b.x - a.x) * s) / count, y: a.y + ((b.y - a.y) * s) / count });
  }
  return out;
}
