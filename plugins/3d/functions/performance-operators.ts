import { defaultPerformance } from './default-performance';
import { enforceUndoBudget } from './enforce-undo-budget';
import { normalizePerformance } from './normalize-performance';
import { PERFORMANCE_CATALOGUE } from './performance';
import type { BlenderSceneDocument } from './scene-types';

/** Performance operators (slice 39, §21): the only mutation path
 * for document.performance, applied server-side. */

export interface PerformanceOperatorInput {
  operator: (typeof PERFORMANCE_CATALOGUE.operators)[number];
  /** Dotted setting path for updateSetting, e.g. 'simplify.enabled'. */
  key?: string | undefined;
  value?: string | number | boolean | undefined;
  jobId?: string | undefined;
  kind?: string | undefined;
  label?: string | undefined;
  priority?: number | undefined;
  /** 0..1 progress delta target for advanceJob. */
  progress?: number | undefined;
  deltaBytes?: number | undefined;
  snapshotBytes?: number | undefined;
  stepKind?: string | undefined;
  imageId?: string | undefined;
  actorId?: string | undefined;
  name?: string | undefined;
  color?: string | undefined;
  objectIds?: string[] | undefined;
  at?: number | undefined;
}

export interface PerformanceOperatorResult {
  message: string;
  output: string[];
}

const SETTING_SECTIONS = [
  'frameBudget',
  'simplify',
  'streaming',
  'depsgraph',
  'undo',
  'jobs',
  'save',
  'load',
  'textureCache',
  'renderer',
  'collaboration',
] as const;

export function applyPerformanceOperator(
  document: BlenderSceneDocument,
  input: PerformanceOperatorInput,
): PerformanceOperatorResult {
  const state = normalizePerformance(document);
  const done = (message: string, output: string[] = []): PerformanceOperatorResult => ({
    message,
    output,
  });
  const now = typeof input.at === 'number' && Number.isFinite(input.at) ? input.at : Date.now();
  const findJob = () => {
    const job = state.jobs.queue.find((entry) => entry.id === input.jobId);
    if (!job) throw new Error(`Unknown job: ${input.jobId ?? ''}`);
    return job;
  };

  switch (input.operator) {
    case 'updateSetting': {
      const [section, field] = (input.key ?? '').split('.');
      if (
        !section ||
        !field ||
        !(SETTING_SECTIONS as readonly string[]).includes(section) ||
        field === 'steps' ||
        field === 'queue' ||
        field === 'presence' ||
        field === 'lastUsed' ||
        field === 'useCounts'
      ) {
        throw new Error(`Unknown performance setting: ${input.key ?? ''}`);
      }
      const target = state[section as (typeof SETTING_SECTIONS)[number]] as unknown as Record<
        string,
        unknown
      >;
      if (!(field in target)) throw new Error(`Unknown performance setting: ${input.key ?? ''}`);
      target[field] =
        field === 'lodDistances' && typeof input.value === 'string'
          ? input.value
              .split(',')
              .map((v) => Number(v.trim()))
              .filter((v) => Number.isFinite(v) && v > 0)
          : input.value;
      const repaired = normalizePerformance(document);
      const evicted = enforceUndoBudget(repaired);
      const value = (
        repaired[section as (typeof SETTING_SECTIONS)[number]] as unknown as Record<string, unknown>
      )[field];
      return done(
        `Setting ${input.key} = ${JSON.stringify(value)}${evicted ? ` (${evicted} undo steps evicted)` : ''}`,
      );
    }
    case 'enqueueJob': {
      const kind = (PERFORMANCE_CATALOGUE.jobKinds as readonly string[]).includes(input.kind ?? '')
        ? (input.kind as (typeof PERFORMANCE_CATALOGUE.jobKinds)[number])
        : null;
      if (!kind) throw new Error(`Unknown job kind: ${input.kind ?? ''}`);
      if (state.jobs.queue.length >= 256) throw new Error('Job queue limit reached');
      const id = `job-${now.toString(36)}-${state.jobs.queue.length + 1}`;
      state.jobs.queue.push({
        id,
        kind,
        label: (input.label ?? `${kind} job`).slice(0, 120),
        priority: Math.round(Math.min(100, Math.max(-100, input.priority ?? 0))),
        status: 'queued',
        progress: 0,
        resumable: true,
        createdAt: now,
      });
      return done(`Job queued: ${id}`, [id]);
    }
    case 'cancelJob': {
      const job = findJob();
      if (job.status === 'done') throw new Error(`Job already done: ${job.id}`);
      job.status = 'cancelled';
      return done(`Job cancelled: ${job.id}`);
    }
    case 'pauseJob': {
      const job = findJob();
      if (!job.resumable) throw new Error(`Job is not resumable: ${job.id}`);
      if (job.status !== 'running' && job.status !== 'queued') {
        throw new Error(`Job cannot pause from ${job.status}: ${job.id}`);
      }
      job.status = 'paused';
      return done(`Job paused at ${Math.round(job.progress * 100)}%: ${job.id}`);
    }
    case 'resumeJob': {
      const job = findJob();
      if (job.status !== 'paused' && job.status !== 'cancelled') {
        throw new Error(`Job cannot resume from ${job.status}: ${job.id}`);
      }
      job.status = 'queued';
      return done(`Job resumed: ${job.id}`);
    }
    case 'advanceJob': {
      const job = findJob();
      if (job.status === 'cancelled' || job.status === 'done') {
        throw new Error(`Job cannot advance from ${job.status}: ${job.id}`);
      }
      job.status = 'running';
      job.progress = Math.min(1, Math.max(job.progress, input.progress ?? job.progress + 0.1));
      if (job.progress >= 1) job.status = 'done';
      return done(`Job ${job.id} ${job.status} ${Math.round(job.progress * 100)}%`);
    }
    case 'setJobPriority': {
      const job = findJob();
      job.priority = Math.round(Math.min(100, Math.max(-100, input.priority ?? 0)));
      return done(`Job ${job.id} priority ${job.priority}`);
    }
    case 'recordUndoStep': {
      const kind = (['mesh', 'sculpt', 'transform', 'other'] as const).includes(
        input.stepKind as 'mesh',
      )
        ? (input.stepKind as 'mesh' | 'sculpt' | 'transform' | 'other')
        : 'other';
      state.undo.steps.push({
        id: `undo-${now.toString(36)}-${state.undo.steps.length + 1}`,
        label: (input.label ?? 'Step').slice(0, 120),
        kind,
        deltaBytes: Math.max(0, Math.round(input.deltaBytes ?? 0)),
        snapshotBytes: Math.max(0, Math.round(input.snapshotBytes ?? input.deltaBytes ?? 0)),
        at: now,
      });
      const evicted = enforceUndoBudget(state);
      return done(
        `Undo step recorded (${state.undo.steps.length} steps${evicted ? `, ${evicted} evicted` : ''})`,
      );
    }
    case 'clearUndoSteps': {
      const count = state.undo.steps.length;
      state.undo.steps = [];
      return done(`Undo steps cleared: ${count}`);
    }
    case 'touchTexture': {
      const imageId = (input.imageId ?? '').slice(0, 100);
      if (!imageId) throw new Error('touchTexture needs an image id');
      state.textureCache.lastUsed[imageId] = now;
      state.textureCache.useCounts[imageId] = (state.textureCache.useCounts[imageId] ?? 0) + 1;
      return done(`Texture touched: ${imageId}`);
    }
    case 'presenceJoin': {
      const actorId = (input.actorId ?? '').slice(0, 100);
      if (!actorId) throw new Error('presenceJoin needs an actor id');
      const existing = state.collaboration.presence.find((p) => p.actorId === actorId);
      if (existing) {
        existing.lastSeenAt = now;
        if (input.name) existing.name = input.name.slice(0, 80);
        return done(`Presence refreshed: ${actorId}`);
      }
      if (state.collaboration.presence.length >= 64) throw new Error('Presence limit reached');
      state.collaboration.presence.push({
        actorId,
        name: (input.name ?? actorId).slice(0, 80),
        color: input.color && /^#[0-9a-f]{6}$/i.test(input.color) ? input.color : '#8a8f98',
        selectedObjectIds: [],
        activeObjectId: '',
        lastSeenAt: now,
      });
      return done(`Presence joined: ${actorId}`);
    }
    case 'presenceLeave': {
      const before = state.collaboration.presence.length;
      state.collaboration.presence = state.collaboration.presence.filter(
        (p) => p.actorId !== input.actorId,
      );
      if (state.collaboration.presence.length === before) {
        throw new Error(`Unknown actor: ${input.actorId ?? ''}`);
      }
      return done(`Presence left: ${input.actorId}`);
    }
    case 'presenceSelect': {
      const actor = state.collaboration.presence.find((p) => p.actorId === input.actorId);
      if (!actor) throw new Error(`Unknown actor: ${input.actorId ?? ''}`);
      actor.selectedObjectIds = (input.objectIds ?? []).slice(0, 512);
      actor.activeObjectId = actor.selectedObjectIds[0] ?? '';
      actor.lastSeenAt = now;
      return done(`Presence selection: ${actor.actorId} → ${actor.selectedObjectIds.length}`);
    }
    case 'resetPerformance': {
      document.performance = defaultPerformance();
      return done('Performance reset to defaults');
    }
    default:
      throw new Error(`Unknown performance operator: ${String(input.operator)}`);
  }
}
