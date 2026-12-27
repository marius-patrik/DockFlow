import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { cadDesigns } from '../db/schema';
import { explodeAssembly } from '../lib/cad/assembly';
import { resolveDesignParameters } from '../lib/cad/resolve-design-parameters';
import {
  nestFlatPattern,
  SHEET_METAL_RULE_LIBRARY,
  sheetMetalFlatPattern,
} from '../lib/cad/sheet-metal';
import { solveSketch } from '../lib/cad/solve-sketch';
import type {
  CadConstraint,
  CadDesign,
  CadMassProperties,
  CadRecomputeResult,
} from '../lib/cad-types';
import { assertWriteBaseCurrent } from './assert-write-base-current';
import { assemblyRequest, hasAssembly } from './cad-assembly';
import { constraintInput, designInput, entityInput, num, pointRefInput } from './cad-input';
import { cadKernelInstalled, callCadKernel } from './cad-kernel';
import { protectedProcedure, requireDb, t } from './procedure';

/**
 * CAD editor (Fusion parity, docs/plans/fusion360-editor.md): design
 * documents persist per account; all geometry runs in the OCCT kernel
 * worker. Every procedure is auto-exposed as an MCP tool
 * (dockflow_cad_*), so agents get exactly the human's control.
 */

const MAX_STEP_BASE64 = 96 * 1024 * 1024;

function toClient(row: typeof cadDesigns.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    document: row.document as CadDesign,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function kernel<T>(request: Record<string, unknown>): Promise<T> {
  if (!cadKernelInstalled()) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'CAD kernel (OCCT) is not installed on the server yet',
    });
  }
  try {
    return await callCadKernel<T>(request);
  } catch (error) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error ? error.message : 'CAD kernel error',
    });
  }
}

/**
 * Solve every constrained sketch before the kernel sees it, so driving
 * dimensions drive the solid. A conflicting sketch is a named error
 * listing the offending constraints; redundant constraints solve fine.
 */
function prepareDesign(document: CadDesign): CadDesign {
  let resolved: CadDesign;
  try {
    resolved = resolveDesignParameters(document);
  } catch (error) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error ? error.message : 'CAD parameter error',
    });
  }
  const solveFeatures = (features: CadDesign['features']) =>
    features.map((feature) => {
      if (feature.kind !== 'sketch' || !feature.constraints?.length) return feature;
      const result = solveSketch(feature.entities, feature.constraints as CadConstraint[]);
      if (!result.solved) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `Sketch ${feature.name} has conflicting constraints: ${result.conflictingConstraintIds.join(', ')}`,
        });
      }
      return { ...feature, entities: result.entities };
    });
  return {
    ...resolved,
    features: solveFeatures(resolved.features),
    componentDefinitions: resolved.componentDefinitions?.map((definition) => ({
      ...definition,
      features: definition.features ? solveFeatures(definition.features) : undefined,
    })),
  };
}

export const cadRouter = t.router({
  kernelStatus: protectedProcedure.query(async () => {
    if (!cadKernelInstalled()) return { installed: false, kernel: null };
    try {
      const health = await callCadKernel<{ kernel: string }>({ op: 'health' });
      return { installed: true, kernel: health.kernel };
    } catch {
      return { installed: false, kernel: null };
    }
  }),
  list: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select({
        id: cadDesigns.id,
        name: cadDesigns.name,
        updatedAt: cadDesigns.updatedAt,
      })
      .from(cadDesigns)
      .where(eq(cadDesigns.userId, ctx.session.user.id))
      .orderBy(desc(cadDesigns.updatedAt));
    return rows.map((row) => ({ ...row, updatedAt: row.updatedAt.toISOString() }));
  }),
  get: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .select()
        .from(cadDesigns)
        .where(and(eq(cadDesigns.id, input.id), eq(cadDesigns.userId, ctx.session.user.id)))
        .limit(1);
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Design not found' });
      return toClient(row);
    }),
  create: protectedProcedure
    .input(z.object({ name: z.string().trim().min(1).max(200), document: designInput }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .insert(cadDesigns)
        .values({ userId: ctx.session.user.id, name: input.name, document: input.document })
        .returning();
      return toClient(row);
    }),
  save: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        name: z.string().trim().min(1).max(200).optional(),
        document: designInput.optional(),
        baseUpdatedAt: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      if (input.baseUpdatedAt) {
        const [current] = await db
          .select({ updatedAt: cadDesigns.updatedAt })
          .from(cadDesigns)
          .where(and(eq(cadDesigns.id, input.id), eq(cadDesigns.userId, ctx.session.user.id)))
          .limit(1);
        assertWriteBaseCurrent(input.baseUpdatedAt, current?.updatedAt);
      }
      const [row] = await db
        .update(cadDesigns)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.document !== undefined ? { document: input.document } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(cadDesigns.id, input.id), eq(cadDesigns.userId, ctx.session.user.id)))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Design not found' });
      return toClient(row);
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const deleted = await db
        .delete(cadDesigns)
        .where(and(eq(cadDesigns.id, input.id), eq(cadDesigns.userId, ctx.session.user.id)))
        .returning({ id: cadDesigns.id });
      if (deleted.length === 0) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Design not found' });
      }
      return { deleted: true };
    }),
  solveSketch: protectedProcedure
    .input(
      z.object({
        entities: z.array(entityInput).max(10000),
        constraints: z.array(constraintInput).max(10000),
        drag: z.object({ point: pointRefInput, x: num, y: num }).optional(),
      }),
    )
    .mutation(async ({ input }) =>
      solveSketch(input.entities, input.constraints as CadConstraint[], input.drag),
    ),
  recompute: protectedProcedure
    .input(z.object({ document: designInput }))
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      if (hasAssembly(document)) {
        const { instances } = await assemblyRequest(ctx.session.user.id, document, prepareDesign);
        return kernel<CadRecomputeResult>({ op: 'assembly', instances });
      }
      return kernel<CadRecomputeResult>({
        op: 'recompute',
        design: prepareDesign(document),
      });
    }),
  exportStep: protectedProcedure
    .input(z.object({ document: designInput }))
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      if (hasAssembly(document)) {
        const { instances } = await assemblyRequest(ctx.session.user.id, document, prepareDesign);
        return kernel<{ dataBase64: string; mass: CadMassProperties }>({
          op: 'exportAssemblyStep',
          instances,
        });
      }
      return kernel<{ dataBase64: string; mass: CadMassProperties }>({
        op: 'exportStep',
        design: prepareDesign(document),
      });
    }),
  /** Assembly analysis: transforms, joint states, diagnostics, BOM,
   * interference volumes, clearances, exploded-view transforms. */
  assemblyAnalysis: protectedProcedure
    .input(
      z.object({
        document: designInput,
        explodeFactor: num.min(0).max(10).optional(),
        clearanceThreshold: num.min(0).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { evaluation, instances } = await assemblyRequest(
        ctx.session.user.id,
        input.document as CadDesign,
        prepareDesign,
      );
      const result = await kernel<CadRecomputeResult>({
        op: 'assembly',
        instances,
        massOnly: true,
      });
      const threshold = input.clearanceThreshold ?? 1;
      return {
        instances: evaluation.instances.map((entry) => ({
          instanceId: entry.instance.id,
          name: entry.instance.name,
          definitionId: entry.instance.definitionId,
          depth: entry.depth,
          path: entry.path,
          grounded: entry.instance.grounded ?? false,
          phantom: entry.instance.phantom ?? false,
          matrix: entry.matrix,
        })),
        joints: evaluation.joints.map((state) => ({
          jointId: state.joint.id,
          name: state.joint.name,
          type: state.joint.type,
          values: state.values,
          clamped: state.clamped,
        })),
        diagnostics: evaluation.diagnostics,
        bom: evaluation.bom,
        mass: result.mass,
        assembly: result.assembly,
        clearanceWarnings: (result.assembly?.clearances ?? []).filter(
          (entry) => entry.distance < threshold,
        ),
        exploded: explodeAssembly(evaluation, input.explodeFactor ?? 0.5),
      };
    }),
  importStep: protectedProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(200),
        dataBase64: z.string().max(MAX_STEP_BASE64),
      }),
    )
    .mutation(async ({ input }) => {
      const result = await kernel<CadRecomputeResult & { stepBase64: string }>({
        op: 'importStep',
        dataBase64: input.dataBase64,
      });
      return { name: input.name, ...result };
    }),
  sheetMetalRules: protectedProcedure.query(async () => SHEET_METAL_RULE_LIBRARY),
  sheetMetalFlatPattern: protectedProcedure
    .input(
      z.object({
        document: designInput,
        stockWidth: num.positive().optional(),
        stockHeight: num.positive().optional(),
        nestGap: num.min(0).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        const pattern = sheetMetalFlatPattern(prepareDesign(input.document as CadDesign));
        return {
          ...pattern,
          nesting:
            input.stockWidth && input.stockHeight
              ? nestFlatPattern(pattern, input.stockWidth, input.stockHeight, input.nestGap ?? 5)
              : null,
        };
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'flat pattern failed',
        });
      }
    }),
});
