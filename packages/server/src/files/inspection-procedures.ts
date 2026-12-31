import type { Dirent } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { activeRepoRoot } from '../active-repo-root';
import { assertWorkspacePathAllowed } from '../assert-workspace-path-allowed';
import { decodeFileBuffer } from '../decode-file-buffer';
import { detectFileEncoding } from '../detect-file-encoding';
import { FILE_ENCODINGS } from '../file-encoding';
import { effectiveHost } from '../hosts/effective-host';
import { remoteList } from '../hosts/remote-list';
import { remoteRead } from '../hosts/remote-read';
import { isEnvFile } from '../is-env-file';
import { isInternalWorkspacePath } from '../is-internal-workspace-path';
import { hostProcedure } from '../procedure';
import { resolveWorkspacePath } from '../resolve-workspace-path';
import { resolvesToForbiddenWorkspacePath } from '../resolves-to-forbidden-workspace-path';
import { MAX_READ_BYTES } from './files-constants';
import { pathInput } from './files-inputs';
import { fsError } from './fs-error';
import { isIgnoredName } from './is-ignored-name';
import { languageForFile } from './language-for-file';

type ReadInput = { path: string; encoding?: (typeof FILE_ENCODINGS)[number] | undefined };

/** Shared read core; readOptional maps only NOT_FOUND to null. */
async function readWorkspaceFile(userId: string, input: ReadInput) {
  const host = await effectiveHost(userId);
  if (host.kind === 'ssh') {
    const result = await remoteRead(host, input.path, input.encoding);
    return { ...result, language: languageForFile(result.path) };
  }
  const root = await activeRepoRoot(userId);
  const { abs, rel } = resolveWorkspacePath(input.path, root);
  await assertWorkspacePathAllowed(abs, { root });
  let buffer: Buffer;
  try {
    const info = await stat(abs);
    if (info.isDirectory()) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: `Is a directory: ${rel}` });
    }
    if (info.size > MAX_READ_BYTES) {
      throw new TRPCError({
        code: 'PAYLOAD_TOO_LARGE',
        message: `File is larger than 1 MB: ${rel}`,
      });
    }
    buffer = await readFile(abs);
  } catch (error) {
    throw fsError(error, rel);
  }
  const encoding = input.encoding ?? detectFileEncoding(buffer);
  const content = decodeFileBuffer(buffer, encoding);
  if (content.slice(0, 8192).includes('\0')) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Binary file: ${rel}` });
  }
  return { path: rel, content, encoding, language: languageForFile(rel) };
}

export const inspectionProcedures = {
  list: hostProcedure
    .input(z.object({ path: z.string().max(1024).optional() }).optional())
    .query(async ({ ctx, input }) => {
      const host = await effectiveHost(ctx.session.user.id);
      if (host.kind === 'ssh') return remoteList(host, input?.path ?? '');
      const root = await activeRepoRoot(ctx.session.user.id);
      const { abs, rel } = resolveWorkspacePath(input?.path ?? '', root);
      await assertWorkspacePathAllowed(abs, { root });
      let dirents: Dirent[];
      try {
        dirents = await readdir(abs, { withFileTypes: true });
      } catch (error) {
        throw fsError(error, rel);
      }
      const entries = await Promise.all(
        dirents
          .filter(
            (dirent) =>
              !isIgnoredName(dirent.name) &&
              !isEnvFile(dirent.name) &&
              !isInternalWorkspacePath(rel ? `${rel}/${dirent.name}` : dirent.name, root),
          )
          .map(async (dirent) => {
            const entryRel = rel ? `${rel}/${dirent.name}` : dirent.name;
            try {
              if (await resolvesToForbiddenWorkspacePath(path.join(abs, dirent.name), root))
                return null;
              const info = await stat(path.join(abs, dirent.name));
              return {
                name: dirent.name,
                path: entryRel,
                type: info.isDirectory() ? ('directory' as const) : ('file' as const),
                symlink: dirent.isSymbolicLink(),
                size: info.isDirectory() ? 0 : info.size,
                modifiedAt: info.mtime.toISOString(),
              };
            } catch {
              return null; // Broken symlink or vanished entry.
            }
          }),
      );
      const visible = entries.filter((entry) => entry !== null);
      visible.sort((a, b) => {
        if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      });
      return { path: rel, entries: visible };
    }),

  read: hostProcedure
    .input(z.object({ path: pathInput, encoding: z.enum(FILE_ENCODINGS).optional() }))
    .query(({ ctx, input }) => readWorkspaceFile(ctx.session.user.id, input)),

  /** Read a file that may legitimately be absent (user snippets,
   * workspace config): absent resolves null instead of a 404
   * response the browser logs as a console error on every mount.
   * Every other failure (forbidden, directory, binary, oversize)
   * still throws exactly as read does. */
  readOptional: hostProcedure
    .input(z.object({ path: pathInput, encoding: z.enum(FILE_ENCODINGS).optional() }))
    .query(async ({ ctx, input }) => {
      try {
        return await readWorkspaceFile(ctx.session.user.id, input);
      } catch (error) {
        if (error instanceof TRPCError && error.code === 'NOT_FOUND') return null;
        throw error;
      }
    }),
};
