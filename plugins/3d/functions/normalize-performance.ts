import { defaultPerformance } from './default-performance';
import { PERFORMANCE_CATALOGUE } from './performance';
import { asNum } from './performance-as-num';
import type { BlenderPerfJob, BlenderPerformance, BlenderSceneDocument } from './scene-types';

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function asInt(value: unknown, fallback: number, min: number, max: number): number {
  return Math.round(asNum(value, fallback, min, max));
}

function asEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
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
