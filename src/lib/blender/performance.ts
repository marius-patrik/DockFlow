import type {
  BlenderObject,
  BlenderPerfJob,
  BlenderPerformance,
  BlenderSceneDocument,
} from './scene-types';

/** Performance & large scenes engine (slice 39, §21): pure, shared.
 * Scene statistics, instancing analysis, frame-budget estimation,
 * simplify/streaming/LOD/progressive-load plans, dependency-graph
 * tagged updates with parallel batches, undo memory budgeting, job
 * queue scheduling, texture-cache accounting, deterministic
 * evaluation hashing, renderer feature matrix and collaboration
 * presence/conflict resolution. Mutations run server-side via
 * blender.performanceOperator. */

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

const PRIMITIVE_ESTIMATE: Record<string, { vertices: number; triangles: number }> = {
  cube: { vertices: 24, triangles: 12 },
  sphere: { vertices: 482, triangles: 960 },
  cylinder: { vertices: 64, triangles: 96 },
  cone: { vertices: 33, triangles: 64 },
  plane: { vertices: 4, triangles: 2 },
  torus: { vertices: 576, triangles: 1152 },
};

const COMPRESSION_RATIO: Record<string, number> = { none: 1, gzip: 0.42, brotli: 0.34 };

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function asBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}
function asNum(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
}
function asInt(value: unknown, fallback: number, min: number, max: number): number {
  return Math.round(asNum(value, fallback, min, max));
}
function asEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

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

export function normalizePerformance(document: BlenderSceneDocument): BlenderPerformance {
  const raw = asRecord(document.performance);
  const d = defaultPerformance();
  const fb = asRecord(raw.frameBudget);
  const si = asRecord(raw.simplify);
  const st = asRecord(raw.streaming);
  const dg = asRecord(raw.depsgraph);
  const un = asRecord(raw.undo);
  const jo = asRecord(raw.jobs);
  const sa = asRecord(raw.save);
  const lo = asRecord(raw.load);
  const tc = asRecord(raw.textureCache);
  const re = asRecord(raw.renderer);
  const co = asRecord(raw.collaboration);

  const lodDistances = (Array.isArray(st.lodDistances) ? st.lodDistances : d.streaming.lodDistances)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0)
    .map((v) => Math.min(100_000, v))
    .sort((a, b) => a - b)
    .slice(0, 8);

  const seenJobs = new Set<string>();
  const queue: BlenderPerfJob[] = [];
  for (const entry of (Array.isArray(jo.queue) ? jo.queue : []).slice(0, 256)) {
    const r = asRecord(entry);
    let id = typeof r.id === 'string' && r.id ? r.id.slice(0, 100) : '';
    if (!id || seenJobs.has(id)) id = `job-${queue.length + 1}`;
    seenJobs.add(id);
    queue.push({
      id,
      kind: asEnum(r.kind, PERFORMANCE_CATALOGUE.jobKinds, 'render'),
      label: typeof r.label === 'string' && r.label ? r.label.slice(0, 120) : 'Job',
      priority: asInt(r.priority, 0, -100, 100),
      status: asEnum(
        r.status,
        ['queued', 'running', 'paused', 'cancelled', 'done'] as const,
        'queued',
      ),
      progress: asNum(r.progress, 0, 0, 1),
      resumable: asBool(r.resumable, true),
      createdAt: asNum(r.createdAt, 0, 0, Number.MAX_SAFE_INTEGER),
    });
  }

  const steps = (Array.isArray(un.steps) ? un.steps : []).slice(-512).map((entry, i) => {
    const r = asRecord(entry);
    return {
      id: typeof r.id === 'string' && r.id ? r.id.slice(0, 100) : `undo-${i + 1}`,
      label: typeof r.label === 'string' && r.label ? r.label.slice(0, 120) : 'Step',
      kind: asEnum(r.kind, ['mesh', 'sculpt', 'transform', 'other'] as const, 'other'),
      deltaBytes: asInt(r.deltaBytes, 0, 0, 2 ** 31),
      snapshotBytes: asInt(r.snapshotBytes, 0, 0, 2 ** 31),
      at: asNum(r.at, 0, 0, Number.MAX_SAFE_INTEGER),
    };
  });

  const seenActors = new Set<string>();
  const presence = [];
  for (const entry of (Array.isArray(co.presence) ? co.presence : []).slice(0, 64)) {
    const r = asRecord(entry);
    const actorId = typeof r.actorId === 'string' ? r.actorId.slice(0, 100) : '';
    if (!actorId || seenActors.has(actorId)) continue;
    seenActors.add(actorId);
    presence.push({
      actorId,
      name: typeof r.name === 'string' && r.name ? r.name.slice(0, 80) : actorId,
      color: typeof r.color === 'string' && /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : '#8a8f98',
      selectedObjectIds: (Array.isArray(r.selectedObjectIds) ? r.selectedObjectIds : [])
        .filter((v): v is string => typeof v === 'string')
        .slice(0, 512),
      activeObjectId: typeof r.activeObjectId === 'string' ? r.activeObjectId.slice(0, 100) : '',
      lastSeenAt: asNum(r.lastSeenAt, 0, 0, Number.MAX_SAFE_INTEGER),
    });
  }

  const ledger = (value: unknown): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(asRecord(value)).slice(0, 1024)) {
      if (typeof v === 'number' && Number.isFinite(v)) out[k.slice(0, 100)] = v;
    }
    return out;
  };

  const state: BlenderPerformance = {
    frameBudget: {
      targetFps: asInt(fb.targetFps, d.frameBudget.targetFps, 1, 480),
      referenceTriangles: asInt(
        fb.referenceTriangles,
        d.frameBudget.referenceTriangles,
        0,
        1_000_000_000,
      ),
    },
    simplify: {
      enabled: asBool(si.enabled, d.simplify.enabled),
      subdivLevelsViewport: asInt(si.subdivLevelsViewport, 2, 0, 6),
      subdivLevelsRender: asInt(si.subdivLevelsRender, 3, 0, 6),
      textureSizeLimit: asInt(si.textureSizeLimit, 2048, 64, 16384),
      childParticleRatio: asNum(si.childParticleRatio, 1, 0, 1),
      aoSteps: asInt(si.aoSteps, 8, 0, 64),
      volumeSteps: asInt(si.volumeSteps, 64, 1, 1024),
      cullCameraFrustum: asBool(si.cullCameraFrustum, true),
    },
    streaming: {
      chunkSizeKb: asInt(st.chunkSizeKb, 256, 16, 8192),
      compression: asEnum(st.compression, PERFORMANCE_CATALOGUE.compressions, 'gzip'),
      lodEnabled: asBool(st.lodEnabled, true),
      lodDistances: lodDistances.length ? lodDistances : d.streaming.lodDistances,
      proxyRatio: asNum(st.proxyRatio, 0.12, 0.01, 1),
    },
    depsgraph: {
      parallelEvaluation: asBool(dg.parallelEvaluation, true),
      workerCount: asInt(dg.workerCount, 4, 1, 64),
    },
    undo: {
      stepLimit: asInt(un.stepLimit, 64, 1, 1024),
      memoryBudgetMb: asInt(un.memoryBudgetMb, 256, 1, 16384),
      deltaUndo: asBool(un.deltaUndo, true),
      steps,
    },
    jobs: { maxConcurrent: asInt(jo.maxConcurrent, 2, 1, 32), queue },
    save: {
      backgroundSave: asBool(sa.backgroundSave, true),
      autosaveMinutes: asNum(sa.autosaveMinutes, 5, 0.5, 120),
    },
    load: {
      progressive: asBool(lo.progressive, true),
      placeholderBounds: asBool(lo.placeholderBounds, true),
      objectsPerBatch: asInt(lo.objectsPerBatch, 50, 1, 5000),
    },
    textureCache: {
      budgetMb: asInt(tc.budgetMb, 512, 16, 65536),
      eviction: asEnum(tc.eviction, PERFORMANCE_CATALOGUE.evictions, 'lru'),
      lastUsed: ledger(tc.lastUsed),
      useCounts: ledger(tc.useCounts),
    },
    renderer: {
      path: asEnum(re.path, PERFORMANCE_CATALOGUE.rendererPaths, 'auto'),
      panelLazyLoad: asBool(re.panelLazyLoad, true),
      panelChunkBudgetKb: asInt(re.panelChunkBudgetKb, 900, 64, 16384),
    },
    collaboration: {
      presenceEnabled: asBool(co.presenceEnabled, true),
      remoteSelection: asBool(co.remoteSelection, true),
      conflictStrategy: asEnum(
        co.conflictStrategy,
        PERFORMANCE_CATALOGUE.conflictStrategies,
        'lastWriter',
      ),
      presence,
    },
  };
  document.performance = state;
  return state;
}

/** Per-object geometry counts: real mesh data, primitive estimates. */
export function objectGeometry(object: BlenderObject): {
  vertices: number;
  faces: number;
  triangles: number;
  bytes: number;
  signature: string;
} {
  if (object.mesh) {
    const vertices = object.mesh.vertices.length;
    const faces = object.mesh.faces.length;
    const triangles = object.mesh.faces.reduce(
      (sum, face) => sum + Math.max(0, face.length - 2),
      0,
    );
    // Position+normal+uv per vertex, 3 uint32 indices per triangle.
    const bytes = vertices * 32 + triangles * 12;
    let checksum = 0;
    for (const v of object.mesh.vertices) checksum += v[0] * 3 + v[1] * 5 + v[2] * 7;
    return {
      vertices,
      faces,
      triangles,
      bytes,
      signature: `mesh:${vertices}:${faces}:${checksum.toFixed(3)}`,
    };
  }
  if (object.kind === 'primitive' && object.primitive) {
    const est = PRIMITIVE_ESTIMATE[object.primitive] ?? { vertices: 0, triangles: 0 };
    return {
      vertices: est.vertices,
      faces: est.triangles,
      triangles: est.triangles,
      bytes: est.vertices * 32 + est.triangles * 12,
      signature: `primitive:${object.primitive}`,
    };
  }
  if (object.assetId) {
    return { vertices: 0, faces: 0, triangles: 0, bytes: 0, signature: `asset:${object.assetId}` };
  }
  return { vertices: 0, faces: 0, triangles: 0, bytes: 0, signature: `empty:${object.id}` };
}

function subdivLevels(object: BlenderObject): number {
  let levels = 0;
  for (const mod of object.modifiers ?? []) {
    if (mod.type === 'subdivision' && mod.showViewport) levels = Math.max(levels, mod.levels);
  }
  return levels;
}

export function sceneStatistics(document: BlenderSceneDocument) {
  const objects = document.objects ?? [];
  let vertices = 0;
  let faces = 0;
  let triangles = 0;
  let geometryBytes = 0;
  let visible = 0;
  const groups = new Map<string, { signature: string; instances: number; trianglesEach: number }>();
  for (const object of objects) {
    const geo = objectGeometry(object);
    vertices += geo.vertices;
    faces += geo.faces;
    triangles += geo.triangles;
    geometryBytes += geo.bytes;
    if (object.visible) visible += 1;
    if (geo.triangles > 0 || object.assetId) {
      const group = groups.get(geo.signature) ?? {
        signature: geo.signature,
        instances: 0,
        trianglesEach: geo.triangles,
      };
      group.instances += 1;
      groups.set(geo.signature, group);
    }
  }
  const instanceGroups = [...groups.values()].sort((a, b) => b.instances - a.instances);
  const drawable = instanceGroups.reduce((sum, g) => sum + g.instances, 0);
  const textureBytes = (document.images ?? []).reduce(
    (sum, image) => sum + Math.round(image.width * image.height * 4 * (4 / 3)),
    0,
  );
  return {
    objects: objects.length,
    visibleObjects: visible,
    vertices,
    faces,
    triangles,
    geometryBytes,
    textureBytes,
    instanceGroups,
    naiveDrawCalls: drawable,
    instancedDrawCalls: instanceGroups.length,
    savedDrawCalls: drawable - instanceGroups.length,
    maxInstancesInGroup: instanceGroups[0]?.instances ?? 0,
  };
}

/** Triangles after simplify subdivision caps (each level ≈ ×4). */
export function simplifiedTriangles(document: BlenderSceneDocument, state: BlenderPerformance) {
  let raw = 0;
  let simplified = 0;
  for (const object of document.objects ?? []) {
    const geo = objectGeometry(object);
    const levels = subdivLevels(object);
    raw += geo.triangles * 4 ** levels;
    const capped = state.simplify.enabled
      ? Math.min(levels, state.simplify.subdivLevelsViewport)
      : levels;
    simplified += geo.triangles * 4 ** capped;
  }
  return { rawTriangles: raw, simplifiedTriangles: simplified };
}

export function frameBudgetEstimate(document: BlenderSceneDocument, state: BlenderPerformance) {
  const stats = sceneStatistics(document);
  const { rawTriangles, simplifiedTriangles: tris } = simplifiedTriangles(document, state);
  const cost = PERFORMANCE_CATALOGUE.costModel;
  let drawCalls = stats.instancedDrawCalls;
  if (state.simplify.enabled && state.simplify.cullCameraFrustum) {
    drawCalls = Math.ceil(drawCalls * cost.frustumSurvival);
  }
  const estimate = (triangles: number, calls: number) =>
    cost.baseMs + (triangles / 100_000) * cost.msPer100kTriangles + calls * cost.msPerDrawCall;
  const frameMs = estimate(tris, drawCalls);
  const budgetMs = 1000 / state.frameBudget.targetFps;
  return {
    targetFps: state.frameBudget.targetFps,
    budgetMs: Math.round(budgetMs * 100) / 100,
    referenceTriangles: state.frameBudget.referenceTriangles,
    rawTriangles,
    triangles: tris,
    drawCalls,
    naiveDrawCalls: stats.naiveDrawCalls,
    estimatedFrameMs: Math.round(frameMs * 100) / 100,
    estimatedFps: frameMs > 0 ? Math.round(1000 / frameMs) : 0,
    withinBudget: frameMs <= budgetMs,
    referenceFrameMs:
      Math.round(estimate(state.frameBudget.referenceTriangles, drawCalls) * 100) / 100,
  };
}

export function simplifyPlan(document: BlenderSceneDocument, state: BlenderPerformance) {
  const limit = state.simplify.textureSizeLimit;
  const images = (document.images ?? []).map((image) => {
    const scale = state.simplify.enabled
      ? Math.min(1, limit / Math.max(image.width, image.height, 1))
      : 1;
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    return {
      id: image.id,
      name: image.name,
      from: [image.width, image.height] as const,
      to: [width, height] as const,
      bytes: Math.round(width * height * 4 * (4 / 3)),
    };
  });
  const particles = (document.particleSystems ?? []).map((system) => {
    const children = system.settings.childrenRender ?? 0;
    const scaled = state.simplify.enabled
      ? Math.round(children * state.simplify.childParticleRatio)
      : children;
    return { id: system.id, name: system.name, children, simplifiedChildren: scaled };
  });
  return {
    enabled: state.simplify.enabled,
    subdivLevelsViewport: state.simplify.subdivLevelsViewport,
    subdivLevelsRender: state.simplify.subdivLevelsRender,
    textureSizeLimit: limit,
    childParticleRatio: state.simplify.childParticleRatio,
    aoSteps: state.simplify.aoSteps,
    volumeSteps: state.simplify.volumeSteps,
    cullCameraFrustum: state.simplify.cullCameraFrustum,
    images,
    particles,
    ...simplifiedTriangles(document, state),
  };
}

export function streamingPlan(document: BlenderSceneDocument, state: BlenderPerformance) {
  const ratio = COMPRESSION_RATIO[state.streaming.compression] ?? 1;
  const chunkBytes = state.streaming.chunkSizeKb * 1024;
  const objects = (document.objects ?? []).map((object) => {
    const geo = objectGeometry(object);
    const compressed = Math.round(geo.bytes * ratio);
    return {
      id: object.id,
      name: object.name,
      bytes: geo.bytes,
      compressedBytes: compressed,
      chunks: geo.bytes === 0 ? 0 : Math.ceil(compressed / chunkBytes),
      proxyBytes: state.streaming.lodEnabled
        ? Math.round(geo.bytes * state.streaming.proxyRatio)
        : geo.bytes,
    };
  });
  const totalBytes = objects.reduce((sum, o) => sum + o.bytes, 0);
  const compressedBytes = objects.reduce((sum, o) => sum + o.compressedBytes, 0);
  const lodBands = state.streaming.lodDistances.map((distance, i) => ({
    fromDistance: distance,
    ratio: state.streaming.lodEnabled ? state.streaming.proxyRatio ** (i + 1) : 1,
    bytes: Math.round(
      totalBytes * (state.streaming.lodEnabled ? state.streaming.proxyRatio ** (i + 1) : 1),
    ),
  }));
  return {
    compression: state.streaming.compression,
    chunkSizeKb: state.streaming.chunkSizeKb,
    lodEnabled: state.streaming.lodEnabled,
    objects,
    totalBytes,
    compressedBytes,
    totalChunks: objects.reduce((sum, o) => sum + o.chunks, 0),
    lodBands,
  };
}

export function progressiveLoadPlan(document: BlenderSceneDocument, state: BlenderPerformance) {
  const ordered = [...(document.objects ?? [])].sort((a, b) =>
    a.visible === b.visible ? a.name.localeCompare(b.name) : a.visible ? -1 : 1,
  );
  const perBatch = state.load.progressive ? state.load.objectsPerBatch : ordered.length || 1;
  const batches = [];
  let cumulative = 0;
  for (let i = 0; i < ordered.length; i += perBatch) {
    const slice = ordered.slice(i, i + perBatch);
    const bytes = slice.reduce((sum, o) => sum + objectGeometry(o).bytes, 0);
    cumulative += bytes;
    batches.push({
      index: batches.length,
      objectIds: slice.map((o) => o.id),
      bytes,
      cumulativeBytes: cumulative,
      placeholders: state.load.placeholderBounds
        ? slice.map((o) => ({
            id: o.id,
            center: o.transform.position,
            size: o.transform.scale.map((v) => Math.abs(v) * 2),
          }))
        : [],
    });
  }
  return { progressive: state.load.progressive, batches, totalObjects: ordered.length };
}

export type DepsgraphChangeKind = 'transform' | 'geometry' | 'material' | 'visibility';

/** Tagged dependency-graph update plan: transform-only edits skip
 * geometry re-evaluation; dependents follow parent links; parallel
 * batches are topological levels capped at the worker count. */
export function depsgraphPlan(
  document: BlenderSceneDocument,
  state: BlenderPerformance,
  changedIds: string[] = [],
  kind: DepsgraphChangeKind = 'transform',
) {
  const objects = document.objects ?? [];
  const byId = new Map(objects.map((o) => [o.id, o]));
  const children = new Map<string, string[]>();
  for (const object of objects) {
    if (object.parentId && byId.has(object.parentId)) {
      const list = children.get(object.parentId) ?? [];
      list.push(object.id);
      children.set(object.parentId, list);
    }
  }
  const seeds = changedIds.filter((id) => byId.has(id));
  const level = new Map<string, number>();
  const queue = seeds.map((id) => ({ id, depth: 0 }));
  while (queue.length) {
    const { id, depth } = queue.shift() as { id: string; depth: number };
    if ((level.get(id) ?? -1) >= depth && level.has(id)) continue;
    level.set(id, Math.max(level.get(id) ?? 0, depth));
    for (const child of children.get(id) ?? []) queue.push({ id: child, depth: depth + 1 });
  }
  const tagged = [...level.entries()].map(([id, depth]) => ({
    id,
    name: byId.get(id)?.name ?? id,
    depth,
    reevaluateGeometry: kind === 'geometry',
    reevaluateTransform: kind === 'transform' || kind === 'geometry',
    reevaluateMaterial: kind === 'material',
  }));
  const maxDepth = tagged.reduce((m, t) => Math.max(m, t.depth), -1);
  const batches: string[][] = [];
  for (let depth = 0; depth <= maxDepth; depth++) {
    const atLevel = tagged.filter((t) => t.depth === depth).map((t) => t.id);
    const width = state.depsgraph.parallelEvaluation ? state.depsgraph.workerCount : 1;
    for (let i = 0; i < atLevel.length; i += width) batches.push(atLevel.slice(i, i + width));
  }
  return {
    kind,
    changedIds: seeds,
    tagged,
    geometryReevaluations: tagged.filter((t) => t.reevaluateGeometry).length,
    skippedGeometry: kind === 'transform' ? tagged.length : 0,
    parallelEvaluation: state.depsgraph.parallelEvaluation,
    workerCount: state.depsgraph.workerCount,
    batches,
  };
}

export function undoReadout(state: BlenderPerformance) {
  const price = (step: BlenderPerformance['undo']['steps'][number]) =>
    state.undo.deltaUndo ? step.deltaBytes : step.snapshotBytes;
  const usedBytes = state.undo.steps.reduce((sum, s) => sum + price(s), 0);
  const snapshotBytes = state.undo.steps.reduce((sum, s) => sum + s.snapshotBytes, 0);
  return {
    stepLimit: state.undo.stepLimit,
    memoryBudgetMb: state.undo.memoryBudgetMb,
    deltaUndo: state.undo.deltaUndo,
    steps: state.undo.steps.length,
    usedBytes,
    usedMb: Math.round((usedBytes / 1_048_576) * 100) / 100,
    snapshotBytes,
    savedBytes: snapshotBytes - usedBytes,
    withinBudget: usedBytes <= state.undo.memoryBudgetMb * 1_048_576,
  };
}

/** Evict oldest undo steps until step limit + memory budget hold. */
export function enforceUndoBudget(state: BlenderPerformance): number {
  let evicted = 0;
  const price = (step: BlenderPerformance['undo']['steps'][number]) =>
    state.undo.deltaUndo ? step.deltaBytes : step.snapshotBytes;
  while (
    state.undo.steps.length > state.undo.stepLimit ||
    state.undo.steps.reduce((sum, s) => sum + price(s), 0) > state.undo.memoryBudgetMb * 1_048_576
  ) {
    if (!state.undo.steps.length) break;
    state.undo.steps.shift();
    evicted += 1;
  }
  return evicted;
}

export function jobSchedule(state: BlenderPerformance) {
  const ordered = [...state.jobs.queue].sort(
    (a, b) => b.priority - a.priority || a.createdAt - b.createdAt || a.id.localeCompare(b.id),
  );
  const running = ordered.filter((j) => j.status === 'running');
  const slots = Math.max(0, state.jobs.maxConcurrent - running.length);
  const next = ordered.filter((j) => j.status === 'queued').slice(0, slots);
  return {
    maxConcurrent: state.jobs.maxConcurrent,
    ordered,
    running: running.map((j) => j.id),
    next: next.map((j) => j.id),
    counts: {
      queued: ordered.filter((j) => j.status === 'queued').length,
      running: running.length,
      paused: ordered.filter((j) => j.status === 'paused').length,
      cancelled: ordered.filter((j) => j.status === 'cancelled').length,
      done: ordered.filter((j) => j.status === 'done').length,
    },
  };
}

export function textureCachePlan(document: BlenderSceneDocument, state: BlenderPerformance) {
  const plan = simplifyPlan(document, state);
  const budgetBytes = state.textureCache.budgetMb * 1_048_576;
  const entries = plan.images.map((image) => ({
    ...image,
    lastUsed: state.textureCache.lastUsed[image.id] ?? 0,
    useCount: state.textureCache.useCounts[image.id] ?? 0,
  }));
  // Eviction candidates first: LRU = oldest last-used, LFU = fewest uses.
  const evictionOrder = [...entries].sort((a, b) =>
    state.textureCache.eviction === 'lru'
      ? a.lastUsed - b.lastUsed || a.id.localeCompare(b.id)
      : a.useCount - b.useCount || a.lastUsed - b.lastUsed || a.id.localeCompare(b.id),
  );
  let residentBytes = entries.reduce((sum, e) => sum + e.bytes, 0);
  const evict: string[] = [];
  for (const entry of evictionOrder) {
    if (residentBytes <= budgetBytes) break;
    evict.push(entry.id);
    residentBytes -= entry.bytes;
  }
  return {
    budgetMb: state.textureCache.budgetMb,
    eviction: state.textureCache.eviction,
    entries,
    totalBytes: entries.reduce((sum, e) => sum + e.bytes, 0),
    residentBytes,
    evict,
    resident: entries.filter((e) => !evict.includes(e.id)).map((e) => e.id),
  };
}

/** Deterministic evaluated-geometry hash: same scene state, same hash. */
export function deterministicHash(document: BlenderSceneDocument, state: BlenderPerformance) {
  const round = (v: number) => Math.round(v * 1e6) / 1e6;
  const summary = {
    simplify: state.simplify.enabled
      ? [state.simplify.subdivLevelsViewport, state.simplify.textureSizeLimit]
      : [null, null],
    objects: [...(document.objects ?? [])]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((o) => {
        const geo = objectGeometry(o);
        return [
          o.id,
          o.kind,
          o.visible ? 1 : 0,
          o.transform.position.map(round),
          o.transform.rotation.map(round),
          o.transform.scale.map(round),
          geo.vertices,
          geo.triangles,
          subdivLevels(o),
        ];
      }),
  };
  const text = JSON.stringify(summary);
  let fnv = 0x811c9dc5;
  let cyrb1 = 0xdeadbeef;
  let cyrb2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    fnv = Math.imul(fnv ^ ch, 0x01000193);
    cyrb1 = Math.imul(cyrb1 ^ ch, 2654435761);
    cyrb2 = Math.imul(cyrb2 ^ ch, 1597334677);
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  return `${hex(fnv)}${hex(cyrb1)}${hex(cyrb2)}`;
}

export interface ConflictEdit {
  actorId: string;
  objectId: string;
  field: string;
  value: string;
  at: number;
}

/** Deterministic conflict resolution: last writer wins; equal
 * timestamps break by actor id so every client agrees. */
export function resolveConflict(state: BlenderPerformance, edits: ConflictEdit[]) {
  const sorted = [...edits].sort((a, b) =>
    state.collaboration.conflictStrategy === 'actorTiebreak'
      ? a.actorId.localeCompare(b.actorId) || a.at - b.at
      : a.at - b.at || a.actorId.localeCompare(b.actorId),
  );
  const winner = sorted[sorted.length - 1] ?? null;
  return { strategy: state.collaboration.conflictStrategy, winner, contenders: edits.length };
}

export function performanceReadout(
  document: BlenderSceneDocument,
  options: {
    changedIds?: string[] | undefined;
    changeKind?: DepsgraphChangeKind | undefined;
    webgpuAvailable?: boolean | undefined;
  } = {},
) {
  const state = normalizePerformance(document);
  const resolvedRenderer =
    state.renderer.path === 'auto'
      ? options.webgpuAvailable
        ? 'webgpu'
        : 'webgl2'
      : state.renderer.path;
  return {
    statistics: sceneStatistics(document),
    frameBudget: frameBudgetEstimate(document, state),
    simplify: simplifyPlan(document, state),
    streaming: streamingPlan(document, state),
    load: progressiveLoadPlan(document, state),
    depsgraph: depsgraphPlan(
      document,
      state,
      options.changedIds ?? (document.objects ?? []).slice(0, 1).map((o) => o.id),
      options.changeKind ?? 'transform',
    ),
    undo: undoReadout(state),
    jobs: jobSchedule(state),
    textureCache: textureCachePlan(document, state),
    hash: deterministicHash(document, state),
    renderer: {
      path: state.renderer.path,
      resolved: resolvedRenderer,
      panelLazyLoad: state.renderer.panelLazyLoad,
      panelChunkBudgetKb: state.renderer.panelChunkBudgetKb,
      features: PERFORMANCE_CATALOGUE.rendererFeatures,
    },
    save: state.save,
    collaboration: {
      presenceEnabled: state.collaboration.presenceEnabled,
      remoteSelection: state.collaboration.remoteSelection,
      conflictStrategy: state.collaboration.conflictStrategy,
      presence: state.collaboration.presence,
    },
  };
}
