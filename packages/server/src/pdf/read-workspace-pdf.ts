import { readFile, stat } from 'node:fs/promises';
import { TRPCError } from '@trpc/server';
import { assertWorkspacePathAllowed } from '../assert-workspace-path-allowed';
import { resolveWorkspacePath } from '../resolve-workspace-path';
import { assertPdfMagic } from './assert-pdf-magic';
import { MAX_PDF_BYTES } from './pdf-constants';

export async function readWorkspacePdf(input: string): Promise<{ rel: string; bytes: Buffer }> {
  const { abs, rel } = resolveWorkspacePath(input);
  if (!rel.toLowerCase().endsWith('.pdf')) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Not a PDF: ${rel}` });
  }
  await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
  let bytes: Buffer;
  try {
    const info = await stat(abs);
    if (info.isDirectory()) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: `Is a directory: ${rel}` });
    }
    if (info.size > MAX_PDF_BYTES) {
      throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: `PDF larger than 64 MB: ${rel}` });
    }
    bytes = await readFile(abs);
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    const code = (error as NodeJS.ErrnoException)?.code;
    throw new TRPCError({
      code: code === 'ENOENT' ? 'NOT_FOUND' : 'INTERNAL_SERVER_ERROR',
      message: code === 'ENOENT' ? `Not found: ${rel}` : `Could not read ${rel}`,
    });
  }
  assertPdfMagic(bytes);
  return { rel, bytes };
}
