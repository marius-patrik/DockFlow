import type { CadCamOperation, CadCamSurface } from '../../cad-types';
import { CamSurfaceModel } from '../cam-surface';
import type { Vec3 } from './additive-catalogue';
import type { InspectionResult } from './additive-result-types';
import { clamp } from './clamp';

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
