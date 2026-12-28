import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { sheetWorkbookSchema } from '../../lib/sheet-model';
import { hostProcedure } from '../procedure';
import { withComputedValues } from '../sheet-calc';
import { workbookToXlsx, xlsxToWorkbook } from '../sheet-xlsx';
import { assertWorkspacePathAllowed, resolveWorkspacePath } from '../workspace-path';
import { assertXlsxPath } from './assert-xlsx-path';
import { MAX_XLSX_BYTES } from './sheet-inputs';

export const fileProcedures = {
  /** Open a workspace .xlsx file (host access). */
  openFile: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .query(async ({ input }) => {
      const { abs, rel } = resolveWorkspacePath(input.path);
      assertXlsxPath(rel);
      await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
      const info = await stat(abs).catch(() => null);
      if (!info?.isFile()) throw new TRPCError({ code: 'NOT_FOUND', message: `Not found: ${rel}` });
      if (info.size > MAX_XLSX_BYTES) {
        throw new TRPCError({
          code: 'PAYLOAD_TOO_LARGE',
          message: `File larger than 64 MB: ${rel}`,
        });
      }
      const name = path.basename(rel).replace(/\.xlsx$/i, '');
      const workbook = withComputedValues(await xlsxToWorkbook(await readFile(abs), name));
      return { path: rel, name, workbook };
    }),
  /** Save a workbook to a workspace .xlsx file (host access). */
  saveFile: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024), workbook: sheetWorkbookSchema }))
    .mutation(async ({ input }) => {
      const { abs, rel } = resolveWorkspacePath(input.path);
      assertXlsxPath(rel);
      await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
      const bytes = await workbookToXlsx(input.workbook);
      await mkdir(path.dirname(abs), { recursive: true });
      await writeFile(abs, bytes);
      return { path: rel, bytes: bytes.length };
    }),
};
