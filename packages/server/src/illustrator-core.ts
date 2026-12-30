import {
  autosavePlan,
  CORE_CATALOGUE,
  coalesceHistory,
  deterministicExport,
  evaluationOrder,
  hitTest,
  performanceBudget,
  queryRect,
  resolveConflicts,
  sceneGraphAudit,
  spatialIndex,
  undoableFor,
  virtualisationPlan,
} from '@dockflow/plugin-vector/functions/illustrator/core-engine';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/** Illustrator slice-33 procedures (parity §27 core engine), auto-MCP. */
const rect = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});

export const illustratorCoreProcedures = {
  coreCatalogue: protectedProcedure.query(async () => ({ items: CORE_CATALOGUE })),
  coreOp: protectedProcedure
    .input(
      z.object({
        op: z.enum([
          'audit',
          'evaluation-order',
          'spatial-index',
          'query-rect',
          'hit-test',
          'coalesce-history',
          'resolve-conflicts',
          'undoable-for',
          'virtualisation',
          'deterministic',
          'performance',
          'autosave',
        ]),
        document: z.unknown().optional(),
        node: z.unknown().optional(),
        rect: rect.optional(),
        x: z.number().optional(),
        y: z.number().optional(),
        zoom: z.number().optional(),
        entries: z.array(z.unknown()).max(10000).optional(),
        local: z.array(z.unknown()).max(10000).optional(),
        remote: z.array(z.unknown()).max(10000).optional(),
        userId: z.string().max(200).optional(),
        intervalSeconds: z.number().optional(),
        dirty: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      switch (input.op) {
        case 'audit':
          return { audit: sceneGraphAudit(input.document) };
        case 'evaluation-order':
          return { order: evaluationOrder(input.node) };
        case 'spatial-index':
          return { index: spatialIndex(input.document) };
        case 'query-rect':
          return {
            ids: queryRect(input.document, input.rect ?? { x: 0, y: 0, width: 0, height: 0 }),
          };
        case 'hit-test':
          return { hit: hitTest(input.document, input.x ?? 0, input.y ?? 0, input.zoom ?? 1) };
        case 'coalesce-history':
          return coalesceHistory(input.entries ?? []);
        case 'resolve-conflicts':
          return resolveConflicts(input.local ?? [], input.remote ?? []);
        case 'undoable-for':
          return undoableFor(input.entries ?? [], input.userId ?? '');
        case 'virtualisation':
          return {
            plan: virtualisationPlan(
              input.document,
              input.rect ?? { x: 0, y: 0, width: 800, height: 600 },
            ),
          };
        case 'deterministic':
          return deterministicExport(input.document);
        case 'performance':
          return { budget: performanceBudget(input.document) };
        case 'autosave':
          return { plan: autosavePlan(input.intervalSeconds ?? 60, input.dirty ?? true) };
      }
    }),
};
