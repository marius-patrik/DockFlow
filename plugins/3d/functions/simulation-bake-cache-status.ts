import type { SimulationBakeCache } from './simulation-repeat-zones';

export function simulationBakeCacheStatus(cache: SimulationBakeCache): {
  baked: boolean;
  inputKey: string | undefined;
  startFrame: number | undefined;
  endFrame: number | undefined;
  substeps: number | undefined;
  frameCount: number;
} {
  const bake = cache.bake;
  return {
    baked: bake !== undefined,
    inputKey: bake?.inputKey,
    startFrame: bake?.startFrame,
    endFrame: bake?.endFrame,
    substeps: bake?.substeps,
    frameCount: bake?.frames.size ?? 0,
  };
}
