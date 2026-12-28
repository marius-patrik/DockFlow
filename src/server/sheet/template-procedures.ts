import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { sheetWorkbooks } from '../../db/schema';
import { sheetWorkbookSchema } from '../../lib/sheet-model';
import { protectedProcedure, requireDb } from '../procedure';
import { SHEET_TEMPLATES, workbookFromTemplate, workbookStatistics } from '../sheet-templates';
import { resolveWorkbookInput } from './resolve-workbook-input';
import { nameInput } from './sheet-inputs';
import { workbookToClient } from './workbook-to-client';

export const templateProcedures = {
  templates: protectedProcedure.query(() => SHEET_TEMPLATES),
  createFromTemplate: protectedProcedure
    .input(z.object({ templateId: z.string().min(1).max(64), name: nameInput.optional() }))
    .mutation(async ({ ctx, input }) => {
      let workbook: ReturnType<typeof workbookFromTemplate>;
      try {
        workbook = workbookFromTemplate(input.templateId);
      } catch {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `Unknown template: ${input.templateId}`,
        });
      }
      const name = input.name ?? workbook.name;
      const db = requireDb();
      const [row] = await db
        .insert(sheetWorkbooks)
        .values({ userId: ctx.session.user.id, name, workbook: { ...workbook, name } })
        .returning();
      return workbookToClient(row);
    }),
  statistics: protectedProcedure
    .input(z.object({ id: z.number().int().optional(), workbook: sheetWorkbookSchema.optional() }))
    .query(async ({ ctx, input }) =>
      workbookStatistics(await resolveWorkbookInput(ctx.session.user.id, input)),
    ),
};
