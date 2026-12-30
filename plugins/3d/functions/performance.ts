export const PERFORMANCE_CATALOGUE = {
  operators: [
    'updateSetting',
    'enqueueJob',
    'cancelJob',
    'pauseJob',
    'resumeJob',
    'advanceJob',
    'setJobPriority',
    'recordUndoStep',
    'clearUndoSteps',
    'touchTexture',
    'presenceJoin',
    'presenceLeave',
    'presenceSelect',
    'resetPerformance',
  ] as const,
  jobKinds: ['simulation', 'render', 'bake'] as const,
  compressions: ['none', 'gzip', 'brotli'] as const,
  evictions: ['lru', 'lfu'] as const,
  rendererPaths: ['auto', 'webgpu', 'webgl2'] as const,
  conflictStrategies: ['lastWriter', 'actorTiebreak'] as const,
  /** Documented cost model for the frame-budget estimate. */
  costModel: {
    /** GPU ms per 100k triangles at PBR shading. */
    msPer100kTriangles: 1.1,
    /** CPU+GPU ms per draw call. */
    msPerDrawCall: 0.012,
    /** Fixed per-frame overhead (compositing, UI). */
    baseMs: 1.5,
    /** Fraction of draw calls surviving frustum culling (estimate). */
    frustumSurvival: 0.6,
  },
  /** WebGPU vs WebGL2 feature matrix (§21). */
  rendererFeatures: [
    { feature: 'instancedDraw', webgpu: true, webgl2: true },
    { feature: 'computeShaders', webgpu: true, webgl2: false },
    { feature: 'storageBuffers', webgpu: true, webgl2: false },
    { feature: 'indirectDraw', webgpu: true, webgl2: false },
    { feature: 'timestampQueries', webgpu: true, webgl2: false },
    { feature: 'multipleRenderTargets', webgpu: true, webgl2: true },
    { feature: 'floatRenderTargets', webgpu: true, webgl2: true },
    { feature: 'textureArrays', webgpu: true, webgl2: true },
    { feature: 'gpuPicking', webgpu: true, webgl2: true },
    { feature: 'sculptComputeBrush', webgpu: true, webgl2: false },
  ] as const,
};

export const PRIMITIVE_ESTIMATE: Record<string, { vertices: number; triangles: number }> = {
  cube: { vertices: 24, triangles: 12 },
  sphere: { vertices: 482, triangles: 960 },
  cylinder: { vertices: 64, triangles: 96 },
  cone: { vertices: 33, triangles: 64 },
  plane: { vertices: 4, triangles: 2 },
  torus: { vertices: 576, triangles: 1152 },
};

export const COMPRESSION_RATIO: Record<string, number> = { none: 1, gzip: 0.42, brotli: 0.34 };

export type DepsgraphChangeKind = 'transform' | 'geometry' | 'material' | 'visibility';

export interface ConflictEdit {
  actorId: string;
  objectId: string;
  field: string;
  value: string;
  at: number;
}
export { depsgraphPlan } from './depsgraph-plan';
export { deterministicHash } from './deterministic-hash';
export { frameBudgetEstimate } from './frame-budget-estimate';
export { jobSchedule } from './job-schedule';
export { normalizePerformance } from './normalize-performance';
export { performanceReadout } from './performance-readout';
export { progressiveLoadPlan } from './progressive-load-plan';
export { resolveConflict } from './resolve-conflict';
export { sceneStatistics } from './scene-statistics';
export { simplifyPlan } from './simplify-plan';
export { streamingPlan } from './streaming-plan';
export { textureCachePlan } from './texture-cache-plan';
export { undoReadout } from './undo-readout';
