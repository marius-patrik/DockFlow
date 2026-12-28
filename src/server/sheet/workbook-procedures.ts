import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { sheetWorkbooks } from '../../db/schema';
import { blankWorkbook, sheetWorkbookSchema } from '../../lib/sheet-model';
import { assertWriteBaseCurrent } from '../assert-write-base-current';
import { protectedProcedure, requireDb } from '../procedure';
import { ownedWorkbook } from './owned-workbook';
import { nameInput } from './sheet-inputs';
import { workbookToClient } from './workbook-to-client';

export const workbookProcedures = {
  list: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select({
        id: sheetWorkbooks.id,
        name: sheetWorkbooks.name,
        createdAt: sheetWorkbooks.createdAt,
        updatedAt: sheetWorkbooks.updatedAt,
      })
      .from(sheetWorkbooks)
      .where(eq(sheetWorkbooks.userId, ctx.session.user.id))
      .orderBy(desc(sheetWorkbooks.updatedAt));
    return rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }),
  get: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) =>
      workbookToClient(await ownedWorkbook(ctx.session.user.id, input.id)),
    ),
  create: protectedProcedure
    .input(z.object({ name: nameInput, workbook: sheetWorkbookSchema.optional() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const workbook = input.workbook ?? blankWorkbook(input.name);
      const [row] = await db
        .insert(sheetWorkbooks)
        .values({ userId: ctx.session.user.id, name: input.name, workbook })
        .returning();
      return workbookToClient(row);
    }),
  update: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        name: nameInput.optional(),
        workbook: sheetWorkbookSchema.optional(),
        baseUpdatedAt: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const current = await ownedWorkbook(ctx.session.user.id, input.id);
      if (input.baseUpdatedAt) assertWriteBaseCurrent(input.baseUpdatedAt, current.updatedAt);
      const [row] = await db
        .update(sheetWorkbooks)
        .set({
          name: input.name ?? current.name,
          workbook: input.workbook ?? current.workbook,
          updatedAt: new Date(),
        })
        .where(eq(sheetWorkbooks.id, input.id))
        .returning();
      return workbookToClient(row);
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await ownedWorkbook(ctx.session.user.id, input.id);
      await db.delete(sheetWorkbooks).where(eq(sheetWorkbooks.id, input.id));
      return { ok: true };
    }),
  duplicate: protectedProcedure
    .input(z.object({ id: z.number().int(), name: nameInput.optional() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const source = await ownedWorkbook(ctx.session.user.id, input.id);
      const workbook = sheetWorkbookSchema.parse(source.workbook);
      const name = input.name ?? `${source.name} copy`;
      const [row] = await db
        .insert(sheetWorkbooks)
        .values({ userId: ctx.session.user.id, name, workbook: { ...workbook, name } })
        .returning();
      return workbookToClient(row);
    }),
};
