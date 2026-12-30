import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { requireDb } from '../require-db';
import { sheetWorkbooks } from '../db/tables/sheet-workbooks';

export async function ownedWorkbook(userId: string, id: number) {
  const db = requireDb();
  const [row] = await db
    .select()
    .from(sheetWorkbooks)
    .where(and(eq(sheetWorkbooks.id, id), eq(sheetWorkbooks.userId, userId)))
    .limit(1);
  if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Workbook not found' });
  return row;
}
