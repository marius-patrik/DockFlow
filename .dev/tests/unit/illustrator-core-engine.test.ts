import { describe, expect, test } from 'bun:test';
import { autosavePlan } from '@dockflow/plugin-vector/functions/illustrator/autosave-plan';
import { coalesceHistory } from '@dockflow/plugin-vector/functions/illustrator/coalesce-history';
import { CORE_CATALOGUE } from '@dockflow/plugin-vector/functions/illustrator/core-engine';
import { hitTest } from '@dockflow/plugin-vector/functions/illustrator/core-engine-hit-test';
import { deterministicExport } from '@dockflow/plugin-vector/functions/illustrator/deterministic-export';
import { evaluationOrder } from '@dockflow/plugin-vector/functions/illustrator/evaluation-order';
import { createDocument } from '@dockflow/plugin-vector/functions/illustrator/model';
import { performanceBudget } from '@dockflow/plugin-vector/functions/illustrator/performance-budget';
import { queryRect } from '@dockflow/plugin-vector/functions/illustrator/query-rect';
import { resolveConflicts } from '@dockflow/plugin-vector/functions/illustrator/resolve-conflicts';
import { sceneGraphAudit } from '@dockflow/plugin-vector/functions/illustrator/scene-graph-audit';
import { spatialIndex } from '@dockflow/plugin-vector/functions/illustrator/spatial-index';
import { undoableFor } from '@dockflow/plugin-vector/functions/illustrator/undoable-for';
import { virtualisationPlan } from '@dockflow/plugin-vector/functions/illustrator/virtualisation-plan';

const shape = (id: string, x: number, y: number) => ({
  kind: 'shape',
  id,
  name: id,
  visible: true,
  locked: false,
  layerId: 'layer-1',
  shape: 'rect',
  x,
  y,
  width: 100,
  height: 80,
});

const docWith = () => {
  const doc = createDocument();
  doc.nodes = [shape('a', 0, 0), shape('b', 50, 40)] as never;
  return doc;
};

describe('vector core engine §27', () => {
  test('catalogue covers all 13 §27 items', () => {
    expect(CORE_CATALOGUE.length).toBe(13);
    expect(CORE_CATALOGUE.filter((c) => c.status === 'full').length).toBe(5);
  });

  test('scene graph audit: stable ids, duplicates, orphans', () => {
    const audit = sceneGraphAudit(docWith());
    expect(audit.objects).toBe(2);
    expect(audit.stableIds).toBe(true);
    const dup = docWith();
    dup.nodes = [shape('a', 0, 0), { ...shape('a', 10, 10), layerId: 'nope' }] as never;
    const bad = sceneGraphAudit(dup);
    expect(bad.duplicateIds).toEqual(['a']);
    expect(bad.orphanLayerRefs).toBe(1);
    expect(bad.stableIds).toBe(false);
    expect(sceneGraphAudit(null).objects).toBe(0);
  });

  test('evaluation order: geometry → appearance → effects → composite', () => {
    const order = evaluationOrder({
      appearance: { items: [{ kind: 'fill' }, { kind: 'stroke' }] },
      effects: [
        { kind: 'blur', visible: true },
        { kind: 'hidden', visible: false },
      ],
    });
    expect(order[0]).toBe('geometry');
    expect(order).toContain('appearance:fill');
    expect(order).toContain('effect:blur');
    expect(order.filter((step) => step.startsWith('effect:'))).toEqual(['effect:blur']);
    expect(order[order.length - 1]).toBe('composite');
  });

  test('spatial index, rect query, virtualisation', () => {
    const doc = docWith();
    expect(spatialIndex(doc).objects).toBe(2);
    expect(queryRect(doc, { x: 0, y: 0, width: 10, height: 10 })).toEqual(['a']);
    const plan = virtualisationPlan(doc, { x: 0, y: 0, width: 800, height: 600 });
    expect(plan.render).toBe(2);
    expect(plan.deferred).toBe(0);
  });

  test('hit test: topmost wins, tolerance scales with zoom', () => {
    const doc = docWith();
    expect(hitTest(doc, 60, 50).id).toBe('b');
    expect(hitTest(doc, 5, 5).id).toBe('a');
    expect(hitTest(doc, 500, 500).id).toBe('');
    expect(hitTest(doc, 500, 500, 2).tolerance).toBe(2);
  });

  test('undo coalescing + per-user undo', () => {
    const entries = [
      { name: 'Move', coalesceKey: 'drag-1', userId: 'alex' },
      { name: 'Move', coalesceKey: 'drag-1', userId: 'alex' },
      { name: 'Move', coalesceKey: 'drag-1', userId: 'alex' },
      { name: 'Recolour', userId: 'sam' },
    ];
    const history = coalesceHistory(entries);
    expect(history.stepCount).toBe(2);
    expect(history.steps[0]!.count).toBe(3);
    expect(undoableFor(entries, 'alex').steps.length).toBe(1);
  });

  test('co-editing conflicts: last writer + tombstones', () => {
    const resolved = resolveConflicts(
      [{ id: 'a', updatedAt: 1, userId: 'p' }],
      [
        { id: 'a', updatedAt: 2, userId: 'q' },
        { id: 'b', updatedAt: 1, userId: 'q', deleted: true },
      ],
    );
    expect(resolved.conflicts).toEqual(['a']);
    expect(resolved.merged.find((m) => m.id === 'a')?.userId).toBe('q');
    expect(resolved.tombstones).toBe(1);
    expect(resolved.alive).toBe(1);
  });

  test('deterministic export, performance, autosave', () => {
    const doc = docWith();
    expect(deterministicExport(doc).hash).toBe(deterministicExport(structuredClone(doc)).hash);
    const budget = performanceBudget(doc);
    expect(budget.budgetMs).toBe(16);
    expect(budget.withinBudget).toBe(true);
    expect(autosavePlan(60, true).action).toContain('autosave');
    expect(autosavePlan(1, false).intervalSeconds).toBe(5);
  });
});
