import { describe, expect, test } from 'bun:test';
import { depsgraphPlan } from '../../../packages/client/src/lib/blender/depsgraph-plan';
import { deterministicHash } from '../../../packages/client/src/lib/blender/deterministic-hash';
import { frameBudgetEstimate } from '../../../packages/client/src/lib/blender/frame-budget-estimate';
import { jobSchedule } from '../../../packages/client/src/lib/blender/job-schedule';
import { normalizePerformance } from '../../../packages/client/src/lib/blender/normalize-performance';
import { applyPerformanceOperator } from '../../../packages/client/src/lib/blender/performance-operators';
import { performanceReadout } from '../../../packages/client/src/lib/blender/performance-readout';
import { progressiveLoadPlan } from '../../../packages/client/src/lib/blender/progressive-load-plan';
import { resolveConflict } from '../../../packages/client/src/lib/blender/resolve-conflict';
import { sceneStatistics } from '../../../packages/client/src/lib/blender/scene-statistics';
import type {
  BlenderObject,
  BlenderSceneDocument,
} from '../../../packages/client/src/lib/blender/scene-types';
import { defaultSceneDocument } from '../../../packages/client/src/lib/blender/scene-types';
import { simplifyPlan } from '../../../packages/client/src/lib/blender/simplify-plan';
import { streamingPlan } from '../../../packages/client/src/lib/blender/streaming-plan';
import { textureCachePlan } from '../../../packages/client/src/lib/blender/texture-cache-plan';
import { undoReadout } from '../../../packages/client/src/lib/blender/undo-readout';

function cube(id: string, parentId?: string): BlenderObject {
  return {
    id,
    name: id,
    kind: 'primitive',
    primitive: 'cube',
    parentId: parentId ?? null,
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    color: '#8a8f98',
    visible: true,
  };
}

function scene(): BlenderSceneDocument {
  const document = defaultSceneDocument();
  document.objects = [cube('a'), cube('b', 'a'), cube('c', 'b')];
  return document;
}

describe('blender performance', () => {
  test('normalize seeds defaults and repairs junk', () => {
    const document = scene();
    const state = normalizePerformance(document);
    expect(state.frameBudget.targetFps).toBe(60);
    expect(state.frameBudget.referenceTriangles).toBe(1_000_000);
    expect(state.streaming.lodDistances).toEqual([25, 60, 150]);

    document.performance = {
      frameBudget: { targetFps: 9999 },
      simplify: { childParticleRatio: 7, textureSizeLimit: 10 },
      streaming: { compression: 'zip', lodDistances: [150, -1, 25, 25] },
      jobs: { maxConcurrent: 0, queue: [{ id: 'j', kind: 'nope' }, { id: 'j' }] },
      renderer: { path: 'vulkan' },
      collaboration: { presence: [{ actorId: 'x' }, { actorId: 'x' }, {}] },
    } as never;
    const repaired = normalizePerformance(document);
    expect(repaired.frameBudget.targetFps).toBe(480);
    expect(repaired.simplify.childParticleRatio).toBe(1);
    expect(repaired.simplify.textureSizeLimit).toBe(64);
    expect(repaired.streaming.compression).toBe('gzip');
    expect(repaired.streaming.lodDistances).toEqual([25, 25, 150]);
    expect(repaired.jobs.maxConcurrent).toBe(1);
    expect(repaired.jobs.queue.length).toBe(2);
    expect(repaired.jobs.queue[1]?.id).not.toBe('j');
    expect(repaired.renderer.path).toBe('auto');
    expect(repaired.collaboration.presence.length).toBe(1);
  });

  test('instancing collapses identical geometry into one draw call', () => {
    const document = scene();
    document.objects = Array.from({ length: 100_000 }, (_, i) => cube(`cube-${i}`));
    const stats = sceneStatistics(document);
    expect(stats.naiveDrawCalls).toBe(100_000);
    expect(stats.instancedDrawCalls).toBe(1);
    expect(stats.savedDrawCalls).toBe(99_999);
    expect(stats.maxInstancesInGroup).toBe(100_000);
    expect(stats.triangles).toBe(1_200_000);
  });

  test('frame budget estimate honours target and simplify caps', () => {
    const document = scene();
    const state = normalizePerformance(document);
    const budget = frameBudgetEstimate(document, state);
    expect(budget.budgetMs).toBeCloseTo(16.67, 1);
    expect(budget.withinBudget).toBe(true);
    expect(budget.referenceTriangles).toBe(1_000_000);

    document.objects[0]!.modifiers = [
      {
        id: 'sub',
        name: 'Subdivision',
        showViewport: true,
        showRender: true,
        type: 'subdivision',
        levels: 4,
        subdivisionType: 'catmullClark',
      },
    ] as never;
    const raw = frameBudgetEstimate(document, state);
    expect(raw.rawTriangles).toBe(12 * 256 + 24);
    applyPerformanceOperator(document, {
      operator: 'updateSetting',
      key: 'simplify.enabled',
      value: true,
    });
    applyPerformanceOperator(document, {
      operator: 'updateSetting',
      key: 'simplify.subdivLevelsViewport',
      value: 1,
    });
    const capped = frameBudgetEstimate(document, normalizePerformance(document));
    expect(capped.triangles).toBe(12 * 4 + 24);
    expect(capped.triangles).toBeLessThan(capped.rawTriangles);
  });

  test('simplify plan caps textures and child particles', () => {
    const document = scene();
    document.images = [
      {
        id: 'img',
        name: 'big',
        width: 4096,
        height: 2048,
        source: 'generated',
        generatedType: 'blank',
        generatedColor: [0, 0, 0, 1],
        colorSpace: 'sRGB',
        alphaMode: 'straight',
        interpolation: 'linear',
        extension: 'repeat',
        fakeUser: false,
      },
    ] as never;
    document.particleSystems = [
      { id: 'ps', name: 'hair', settings: { childrenRender: 1000 } },
    ] as never;
    applyPerformanceOperator(document, {
      operator: 'updateSetting',
      key: 'simplify.enabled',
      value: true,
    });
    applyPerformanceOperator(document, {
      operator: 'updateSetting',
      key: 'simplify.childParticleRatio',
      value: 0.25,
    });
    const plan = simplifyPlan(document, normalizePerformance(document));
    expect(plan.images[0]?.to).toEqual([2048, 1024]);
    expect(plan.particles[0]?.simplifiedChildren).toBe(250);
  });

  test('streaming + progressive load plans chunk and batch', () => {
    const document = scene();
    const state = normalizePerformance(document);
    const streaming = streamingPlan(document, state);
    expect(streaming.totalBytes).toBeGreaterThan(0);
    expect(streaming.compressedBytes).toBeLessThan(streaming.totalBytes);
    expect(streaming.lodBands.length).toBe(3);
    expect(streaming.lodBands[2]!.bytes).toBeLessThan(streaming.lodBands[0]!.bytes);

    applyPerformanceOperator(document, {
      operator: 'updateSetting',
      key: 'load.objectsPerBatch',
      value: 2,
    });
    const load = progressiveLoadPlan(document, normalizePerformance(document));
    expect(load.batches.length).toBe(2);
    expect(load.batches[0]?.placeholders.length).toBe(2);
    expect(load.batches[1]?.cumulativeBytes).toBeGreaterThan(load.batches[0]!.cumulativeBytes);
  });

  test('depsgraph: transform edits skip geometry, dependents tagged, batches parallel', () => {
    const document = scene();
    const state = normalizePerformance(document);
    const plan = depsgraphPlan(document, state, ['a'], 'transform');
    expect(plan.tagged.map((t) => t.id)).toEqual(['a', 'b', 'c']);
    expect(plan.geometryReevaluations).toBe(0);
    expect(plan.skippedGeometry).toBe(3);
    expect(plan.batches).toEqual([['a'], ['b'], ['c']]);

    const geometry = depsgraphPlan(document, state, ['b'], 'geometry');
    expect(geometry.geometryReevaluations).toBe(2);

    applyPerformanceOperator(document, {
      operator: 'updateSetting',
      key: 'depsgraph.parallelEvaluation',
      value: false,
    });
    const serial = depsgraphPlan(document, normalizePerformance(document), ['a'], 'transform');
    expect(serial.batches.flat().length).toBe(3);
  });

  test('undo delta budgeting evicts oldest over limit and budget', () => {
    const document = scene();
    applyPerformanceOperator(document, {
      operator: 'updateSetting',
      key: 'undo.stepLimit',
      value: 2,
    });
    for (let i = 0; i < 4; i++) {
      applyPerformanceOperator(document, {
        operator: 'recordUndoStep',
        label: `stroke ${i}`,
        stepKind: 'sculpt',
        deltaBytes: 1000,
        snapshotBytes: 100_000,
        at: i,
      });
    }
    const state = normalizePerformance(document);
    expect(state.undo.steps.length).toBe(2);
    const readout = undoReadout(state);
    expect(readout.usedBytes).toBe(2000);
    expect(readout.savedBytes).toBe(198_000);
    applyPerformanceOperator(document, { operator: 'clearUndoSteps' });
    expect(normalizePerformance(document).undo.steps.length).toBe(0);
  });

  test('job queue: priority order, concurrency slots, pause/resume/cancel', () => {
    const document = scene();
    applyPerformanceOperator(document, {
      operator: 'updateSetting',
      key: 'jobs.maxConcurrent',
      value: 1,
    });
    const low = applyPerformanceOperator(document, {
      operator: 'enqueueJob',
      kind: 'bake',
      priority: 1,
      at: 1,
    }).output[0]!;
    const high = applyPerformanceOperator(document, {
      operator: 'enqueueJob',
      kind: 'render',
      priority: 10,
      at: 2,
    }).output[0]!;
    const schedule = jobSchedule(normalizePerformance(document));
    expect(schedule.ordered[0]?.id).toBe(high);
    expect(schedule.next).toEqual([high]);

    applyPerformanceOperator(document, { operator: 'advanceJob', jobId: high, progress: 0.5 });
    applyPerformanceOperator(document, { operator: 'pauseJob', jobId: high });
    expect(jobSchedule(normalizePerformance(document)).counts.paused).toBe(1);
    applyPerformanceOperator(document, { operator: 'resumeJob', jobId: high });
    applyPerformanceOperator(document, { operator: 'advanceJob', jobId: high, progress: 1 });
    expect(jobSchedule(normalizePerformance(document)).counts.done).toBe(1);
    applyPerformanceOperator(document, { operator: 'cancelJob', jobId: low });
    expect(() =>
      applyPerformanceOperator(document, { operator: 'advanceJob', jobId: low }),
    ).toThrow();
    expect(() =>
      applyPerformanceOperator(document, { operator: 'enqueueJob', kind: 'nope' }),
    ).toThrow();
  });

  test('texture cache eviction follows LRU ledger and budget', () => {
    const document = scene();
    const image = (id: string) => ({
      id,
      name: id,
      width: 4096,
      height: 4096,
      source: 'generated',
      generatedType: 'blank',
      generatedColor: [0, 0, 0, 1],
      colorSpace: 'sRGB',
      alphaMode: 'straight',
      interpolation: 'linear',
      extension: 'repeat',
      fakeUser: false,
    });
    document.images = [image('old'), image('new')] as never;
    applyPerformanceOperator(document, {
      operator: 'updateSetting',
      key: 'textureCache.budgetMb',
      value: 100,
    });
    applyPerformanceOperator(document, { operator: 'touchTexture', imageId: 'old', at: 1 });
    applyPerformanceOperator(document, { operator: 'touchTexture', imageId: 'new', at: 2 });
    const plan = textureCachePlan(document, normalizePerformance(document));
    expect(plan.evict).toEqual(['old']);
    expect(plan.resident).toEqual(['new']);
  });

  test('deterministic hash: stable for same state, changes with scene', () => {
    const document = scene();
    const state = normalizePerformance(document);
    const first = deterministicHash(document, state);
    expect(deterministicHash(structuredClone(document), state)).toBe(first);
    document.objects[0]!.transform.position = [1, 0, 0];
    expect(deterministicHash(document, state)).not.toBe(first);
  });

  test('presence + deterministic conflict resolution', () => {
    const document = scene();
    applyPerformanceOperator(document, {
      operator: 'presenceJoin',
      actorId: 'alice',
      name: 'Alice',
      at: 1,
    });
    applyPerformanceOperator(document, {
      operator: 'presenceSelect',
      actorId: 'alice',
      objectIds: ['a', 'b'],
      at: 2,
    });
    const state = normalizePerformance(document);
    expect(state.collaboration.presence[0]?.selectedObjectIds).toEqual(['a', 'b']);
    const conflict = resolveConflict(state, [
      { actorId: 'bob', objectId: 'a', field: 'name', value: 'B', at: 5 },
      { actorId: 'alice', objectId: 'a', field: 'name', value: 'A', at: 5 },
    ]);
    expect(conflict.winner?.actorId).toBe('bob');
    applyPerformanceOperator(document, { operator: 'presenceLeave', actorId: 'alice' });
    expect(normalizePerformance(document).collaboration.presence.length).toBe(0);
  });

  test('readout bundles every §21 surface; bad settings rejected', () => {
    const document = scene();
    const readout = performanceReadout(document, { webgpuAvailable: true });
    expect(readout.renderer.resolved).toBe('webgpu');
    expect(readout.renderer.features.length).toBe(10);
    expect(readout.hash.length).toBe(24);
    expect(readout.depsgraph.skippedGeometry).toBeGreaterThan(0);
    expect(() =>
      applyPerformanceOperator(document, {
        operator: 'updateSetting',
        key: 'simplify.nope',
        value: 1,
      }),
    ).toThrow();
    expect(() =>
      applyPerformanceOperator(document, {
        operator: 'updateSetting',
        key: 'undo.steps',
        value: 1,
      }),
    ).toThrow();
  });
});
