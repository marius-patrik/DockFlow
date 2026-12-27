import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { cadDesigns } from '../db/schema';
import type { CadDesign, CadMassProperties, CadRecomputeResult } from '../lib/cad-types';
import { assertWriteBaseCurrent } from './assert-write-base-current';
import { cadKernelInstalled, callCadKernel } from './cad-kernel';
import { protectedProcedure, requireDb, t } from './procedure';

/**
 * CAD editor (Fusion parity, docs/plans/fusion360-editor.md): design
 * documents persist per account; all geometry runs in the OCCT kernel
 * worker. Every procedure is auto-exposed as an MCP tool
 * (dockflow_cad_*), so agents get exactly the human's control.
 */

const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;
const MAX_STEP_BASE64 = 96 * 1024 * 1024;

const num = z.number().finite().min(-1e6).max(1e6);
const entityInput = z.discriminatedUnion('type', [
  z.object({ type: z.literal('line'), x1: num, y1: num, x2: num, y2: num }),
  z.object({
    type: z.literal('arc'),
    x1: num,
    y1: num,
    xm: num,
    ym: num,
    x2: num,
    y2: num,
  }),
  z.object({ type: z.literal('circle'), cx: num, cy: num, r: num.positive() }),
]);
const featureInput = z.discriminatedUnion('kind', [
  z.object({
    id: z.string().min(1).max(100),
    kind: z.literal('sketch'),
    name: z.string().trim().min(1).max(200),
    plane: z.literal('XY'),
    entities: z.array(entityInput).max(10000),
  }),
  z.object({
    id: z.string().min(1).max(100),
    kind: z.literal('extrude'),
    name: z.string().trim().min(1).max(200),
    sketchId: z.string().min(1).max(100),
    depth: num.refine((value) => value !== 0, 'depth must be non-zero'),
    operation: z.enum(['new', 'join', 'cut']),
    suppressed: z.boolean().optional(),
  }),
]);
const designInput = z
  .object({
    version: z.literal(1),
    units: z.literal('mm'),
    features: z.array(featureInput).max(1000),
  })
  .refine((doc) => Buffer.byteLength(JSON.stringify(doc), 'utf8') <= MAX_DOCUMENT_BYTES, {
    message: 'CAD document exceeds 4 MB',
  });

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
  recompute: protectedProcedure
    .input(z.object({ document: designInput }))
    .mutation(async ({ input }) =>
      kernel<CadRecomputeResult>({ op: 'recompute', design: input.document }),
    ),
  exportStep: protectedProcedure
    .input(z.object({ document: designInput }))
    .mutation(async ({ input }) =>
      kernel<{ dataBase64: string; mass: CadMassProperties }>({
        op: 'exportStep',
        design: input.document,
      }),
    ),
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
});
