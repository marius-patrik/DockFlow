import type { BlenderPerformance } from './scene-types';

export function defaultPerformance(): BlenderPerformance {
  return {
    frameBudget: { targetFps: 60, referenceTriangles: 1_000_000 },
    simplify: {
      enabled: false,
      subdivLevelsViewport: 2,
      subdivLevelsRender: 3,
      textureSizeLimit: 2048,
      childParticleRatio: 1,
      aoSteps: 8,
      volumeSteps: 64,
      cullCameraFrustum: true,
    },
    streaming: {
      chunkSizeKb: 256,
      compression: 'gzip',
      lodEnabled: true,
      lodDistances: [25, 60, 150],
      proxyRatio: 0.12,
    },
    depsgraph: { parallelEvaluation: true, workerCount: 4 },
    undo: { stepLimit: 64, memoryBudgetMb: 256, deltaUndo: true, steps: [] },
    jobs: { maxConcurrent: 2, queue: [] },
    save: { backgroundSave: true, autosaveMinutes: 5 },
    load: { progressive: true, placeholderBounds: true, objectsPerBatch: 50 },
    textureCache: { budgetMb: 512, eviction: 'lru', lastUsed: {}, useCounts: {} },
    renderer: { path: 'auto', panelLazyLoad: true, panelChunkBudgetKb: 900 },
    collaboration: {
      presenceEnabled: true,
      remoteSelection: true,
      conflictStrategy: 'lastWriter',
      presence: [],
    },
  };
}
