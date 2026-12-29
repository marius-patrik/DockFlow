import { describe, expect, test } from 'bun:test';
import {
  applyParticleOperator,
  evaluateParticleSystem,
  normalizeParticleSystems,
  PARTICLE_CATALOGUE,
} from '../../../packages/client/src/lib/blender/particles';
import { defaultSceneDocument } from '../../../packages/client/src/lib/blender/scene-types';

function sceneWithEmitter(settings = {}) {
  const document = defaultSceneDocument();
  const result = applyParticleOperator(document, 'add', {
    objectId: 'cube',
    type: 'emitter',
    settings: { count: 100, frameStart: 1, frameEnd: 10, lifetime: 50, ...settings },
  });
  return { document, system: result.system as NonNullable<typeof result.system> };
}

function sceneWithHair(settings = {}) {
  const document = defaultSceneDocument();
  const result = applyParticleOperator(document, 'add', {
    objectId: 'cube',
    type: 'hair',
    settings: { count: 40, hairLength: 0.5, ...settings },
  });
  return { document, system: result.system as NonNullable<typeof result.system> };
}

describe('particle emission + physics', () => {
  test('catalogue covers types, physics, render, kink, brushes', () => {
    expect(PARTICLE_CATALOGUE.types).toContain('hair');
    expect(PARTICLE_CATALOGUE.physicsTypes).toContain('newtonian');
    expect(PARTICLE_CATALOGUE.renderTypes).toContain('path');
    expect(PARTICLE_CATALOGUE.kinks).toContain('braid');
    expect(PARTICLE_CATALOGUE.groomBrushes).toContain('comb');
  });

  test('emission spreads over frames and lifetime culls', () => {
    const { document, system } = sceneWithEmitter();
    expect(evaluateParticleSystem(document, system, 0).aliveCount).toBe(0);
    const mid = evaluateParticleSystem(document, system, 30);
    expect(mid.bornCount).toBe(100);
    expect(mid.aliveCount).toBe(100);
    const late = evaluateParticleSystem(document, system, 100);
    expect(late.aliveCount).toBe(0);
    expect(late.deadCount).toBe(100);
  });

  test('evaluation is deterministic for same seed, differs by seed', () => {
    const { document, system } = sceneWithEmitter();
    const a = evaluateParticleSystem(document, system, 30);
    const b = evaluateParticleSystem(document, system, 30);
    expect(a.particles[0]?.position).toEqual(b.particles[0]?.position);
    system.seed = 7;
    const c = evaluateParticleSystem(document, system, 30);
    expect(c.particles[0]?.position).not.toEqual(a.particles[0]?.position);
  });

  test('gravity pulls particles down, none physics holds position', () => {
    const { document, system } = sceneWithEmitter({ velocityNormal: 0 });
    const evaluation = evaluateParticleSystem(document, system, 30);
    expect(evaluation.meanVelocity[1]).toBeLessThan(0);
    expect(evaluation.bounds?.min[1]).toBeLessThan(-0.5);
    system.settings.physicsType = 'none';
    const held = evaluateParticleSystem(document, system, 30);
    expect(held.meanVelocity).toEqual([0, 0, 0]);
    expect(held.bounds?.min[1]).toBeGreaterThanOrEqual(-0.51);
  });

  test('verts + volume emission and grid distribution evaluate', () => {
    for (const emitFrom of ['verts', 'volume'] as const) {
      const { document, system } = sceneWithEmitter({ emitFrom, distribution: 'grid' });
      expect(evaluateParticleSystem(document, system, 30).aliveCount).toBe(100);
    }
  });

  test('children multiply emitter particles with parent links', () => {
    const { document, system } = sceneWithEmitter({
      childrenType: 'simple',
      childrenDisplay: 3,
    });
    const evaluation = evaluateParticleSystem(document, system, 30);
    expect(evaluation.childCount).toBe(300);
    expect(evaluation.particles.filter((particle) => particle.child)).toHaveLength(300);
    expect(evaluation.aliveCount).toBe(100);
  });

  test('boids warns and evaluates as Newtonian', () => {
    const { document, system } = sceneWithEmitter({ physicsType: 'boids' });
    const evaluation = evaluateParticleSystem(document, system, 30);
    expect(evaluation.warnings.some((warning) => warning.includes('boids'))).toBe(true);
    expect(evaluation.aliveCount).toBe(100);
  });
});

describe('hair', () => {
  test('strands root on surface with segment points and radii', () => {
    const { document, system } = sceneWithHair({ hairSegments: 4, closeTip: true });
    const evaluation = evaluateParticleSystem(document, system, 1);
    expect(evaluation.aliveCount).toBe(40);
    expect(evaluation.strandCount).toBe(40);
    expect(evaluation.strands[0]?.points).toHaveLength(5);
    expect(evaluation.strands[0]?.tipRadius).toBe(0);
  });

  test('children simple + interpolated and kink deform strands', () => {
    const simple = sceneWithHair({ childrenType: 'simple', childrenDisplay: 2, kink: 'curl' });
    const simpleEval = evaluateParticleSystem(simple.document, simple.system, 1);
    expect(simpleEval.childCount).toBe(80);
    expect(simpleEval.strandCount).toBe(120);
    const interp = sceneWithHair({ childrenType: 'interpolated', childrenDisplay: 1 });
    expect(evaluateParticleSystem(interp.document, interp.system, 1).strandCount).toBe(80);
  });

  test('groom brushes comb, length, cut, smooth, clear', () => {
    const { document, system } = sceneWithHair();
    const before = evaluateParticleSystem(document, system, 1).strands[0]?.points.at(-1);
    applyParticleOperator(document, 'groom', {
      systemId: system.id,
      brush: 'comb',
      amount: 0.3,
      direction: [1, 0, 0],
    });
    const after = evaluateParticleSystem(document, system, 1).strands[0]?.points.at(-1);
    expect((after?.[0] ?? 0) - (before?.[0] ?? 0)).toBeCloseTo(0.3, 5);
    applyParticleOperator(document, 'groom', { systemId: system.id, brush: 'cut', amount: 0.5 });
    expect(system.groom?.lengthScale[0]).toBeLessThanOrEqual(0.5);
    applyParticleOperator(document, 'groom', { systemId: system.id, brush: 'smooth', amount: 0.5 });
    applyParticleOperator(document, 'clearGroom', { systemId: system.id });
    expect(system.groom).toBeUndefined();
  });

  test('convert hair to curves object with splines', () => {
    const { document, system } = sceneWithHair();
    const result = applyParticleOperator(document, 'convertToCurves', { systemId: system.id });
    const created = document.objects.find((object) => object.id === result.createdObjectId);
    expect(created?.kind).toBe('curve');
    expect(created?.curve?.splines).toHaveLength(40);
  });
});

describe('operators + cache', () => {
  test('duplicate, copy to selected, rename, remove', () => {
    const { document, system } = sceneWithEmitter();
    const duplicate = applyParticleOperator(document, 'duplicate', { systemId: system.id });
    expect(duplicate.system?.name).not.toBe(system.name);
    applyParticleOperator(document, 'copyToSelected', {
      systemId: system.id,
      targetObjectIds: ['camera'],
    });
    expect(document.particleSystems?.filter((s) => s.objectId === 'camera')).toHaveLength(1);
    applyParticleOperator(document, 'rename', { systemId: system.id, name: 'Sparks' });
    expect(system.name).toBe('Sparks');
    applyParticleOperator(document, 'remove', { systemId: system.id });
    expect(document.particleSystems?.some((s) => s.id === system.id)).toBe(false);
  });

  test('bake records alive counts, free bake clears', () => {
    const { document, system } = sceneWithEmitter();
    const result = applyParticleOperator(document, 'bake', { systemId: system.id });
    expect(result.message).toContain('Baked');
    expect(system.cache?.baked).toBe(true);
    expect(Math.max(...(system.cache?.frames ?? []))).toBe(100);
    applyParticleOperator(document, 'freeBake', { systemId: system.id });
    expect(system.cache).toBeUndefined();
  });

  test('convert emitter to point cloud with velocity/age attributes', () => {
    const { document, system } = sceneWithEmitter();
    const result = applyParticleOperator(document, 'convertToPointCloud', {
      systemId: system.id,
      frame: 30,
    });
    const created = document.objects.find((object) => object.id === result.createdObjectId);
    expect(created?.kind).toBe('pointCloud');
    expect(created?.pointCloud?.points).toHaveLength(100);
    expect(created?.pointCloud?.attributes.map((attribute) => attribute.name)).toEqual([
      'velocity',
      'age',
      'lifetime',
    ]);
  });

  test('normalize drops orphans and clamps settings', () => {
    const { document, system } = sceneWithEmitter();
    system.settings.count = 999999;
    document.particleSystems?.push({ ...system, id: 'orphan', objectId: 'missing' });
    normalizeParticleSystems(document);
    expect(document.particleSystems).toHaveLength(1);
    expect(document.particleSystems?.[0]?.settings.count).toBe(20000);
  });

  test('add rejects non-mesh emitter, groom rejects emitter', () => {
    const document = defaultSceneDocument();
    expect(() =>
      applyParticleOperator(document, 'add', { objectId: 'camera', type: 'emitter' }),
    ).toThrow();
    const { document: doc2, system } = sceneWithEmitter();
    expect(() =>
      applyParticleOperator(doc2, 'groom', { systemId: system.id, brush: 'comb' }),
    ).toThrow();
  });
});
