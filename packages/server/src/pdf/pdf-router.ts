import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { assertWorkspacePathAllowed } from '../assert-workspace-path-allowed';
import { decodeBase64WithCap } from '../decode-base64-with-cap';
import { hostProcedure, t } from '../procedure';
import { resolveWorkspacePath } from '../resolve-workspace-path';
import { annotationsRouter } from './annotation-procedures';
import { assertPdfMagic } from './assert-pdf-magic';
import { MAX_PDF_BYTES, MAX_UPLOAD_BASE64 } from './pdf-constants';
import { readWorkspacePdf } from './read-workspace-pdf';

export const pdfRouter = t.router({
  annotations: annotationsRouter,

  /** Base64 fallback for reading a workspace PDF when /api/pdf/file is
   * not wired in server/index.ts yet. Prefer the streaming route. */
  readFile: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .query(async ({ input }) => {
      const { rel, bytes } = await readWorkspacePdf(input.path);
      return { path: rel, dataBase64: bytes.toString('base64'), bytes: bytes.length };
    }),

  /** Store an uploaded PDF under uploads/ (name sanitised, never overwrites). */
  upload: hostProcedure
    .input(
      z.object({
        name: z.string().min(1).max(255),
        dataBase64: z.string().min(1).max(MAX_UPLOAD_BASE64),
      }),
    )
    .mutation(async ({ input }) => {
      const base = path
        .basename(input.name)
        .replace(/[^\w.\- ]+/g, '_')
        .replace(/^\.+/, '');
      const fileName = base.toLowerCase().endsWith('.pdf') ? base : `${base || 'document'}.pdf`;
      let bytes: Buffer;
      try {
        bytes = decodeBase64WithCap(input.dataBase64, MAX_PDF_BYTES);
      } catch {
        throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Upload too large' });
      }
      if (bytes.length === 0) {
        throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Upload too large' });
      }
      assertPdfMagic(bytes);
      const dir = resolveWorkspacePath('uploads');
      await assertWorkspacePathAllowed(dir.abs, { forbidInternalDirs: true });
      await mkdir(dir.abs, { recursive: true });
      // Never overwrite: doc.pdf -> doc-1.pdf -> doc-2.pdf …
      const stem = fileName.slice(0, -4);
      for (let attempt = 0; attempt < 1000; attempt += 1) {
        const candidate = attempt === 0 ? fileName : `${stem}-${attempt}.pdf`;
        const { abs, rel } = resolveWorkspacePath(`uploads/${candidate}`);
        try {
          await writeFile(abs, bytes, { flag: 'wx' });
          return { path: rel, bytes: bytes.length };
        } catch (error) {
          if ((error as NodeJS.ErrnoException)?.code === 'EEXIST') continue;
          throw error;
        }
      }
      throw new TRPCError({ code: 'CONFLICT', message: 'Could not find a free upload name' });
    }),
});
