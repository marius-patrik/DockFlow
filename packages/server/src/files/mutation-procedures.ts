import { cp, mkdir, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { activeRepoRoot } from '../active-repo-root';
import { assertWorkspacePathAllowed } from '../assert-workspace-path-allowed';
import { decodeBase64WithCap } from '../decode-base64-with-cap';
import { encodeFileContent } from '../encode-file-content';
import { FILE_ENCODINGS } from '../file-encoding';
import { moveToTrash } from '../file-trash/move-to-trash';
import { purgeExpiredTrash } from '../file-trash/purge-expired-trash';
import { readTrashEntries } from '../file-trash/read-trash-entries';
import { restoreTrashEntry } from '../file-trash/restore-trash-entry';
import { effectiveHost } from '../hosts/effective-host';
import { remoteCopy } from '../hosts/remote-copy';
import { remoteCreate } from '../hosts/remote-create';
import { remoteDelete } from '../hosts/remote-delete';
import { remoteRename } from '../hosts/remote-rename';
import { remoteUpload } from '../hosts/remote-upload';
import { remoteWrite } from '../hosts/remote-write';
import { isEnvFile } from '../is-env-file';
import { isInternalWorkspacePath } from '../is-internal-workspace-path';
import { hostProcedure } from '../procedure';
import { resolveWorkspacePath } from '../resolve-workspace-path';
import { assertMutablePath } from './assert-mutable-path';
import { pathInput } from './files-inputs';
import { fsError } from './fs-error';

export const mutationProcedures = {
  write: hostProcedure
    .input(
      z.object({
        path: pathInput,
        content: z.string().max(2_000_000),
        encoding: z.enum(FILE_ENCODINGS).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const host = await effectiveHost(ctx.session.user.id);
      if (host.kind === 'ssh') {
        return remoteWrite(host, input.path, input.content, input.encoding);
      }
      const root = await activeRepoRoot(ctx.session.user.id);
      const { abs, rel } = resolveWorkspacePath(input.path, root);
      assertMutablePath(rel, root);
      await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true, root });
      let bytes: Buffer;
      try {
        bytes = encodeFileContent(input.content, input.encoding ?? 'utf8');
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Encoding failed',
        });
      }
      try {
        await mkdir(path.dirname(abs), { recursive: true });
        await writeFile(abs, bytes);
      } catch (error) {
        throw fsError(error, rel);
      }
      return { path: rel, bytes: bytes.length };
    }),

  create: hostProcedure
    .input(z.object({ path: pathInput, type: z.enum(['file', 'directory']) }))
    .mutation(async ({ ctx, input }) => {
      const host = await effectiveHost(ctx.session.user.id);
      if (host.kind === 'ssh') return remoteCreate(host, input.path, input.type);
      const root = await activeRepoRoot(ctx.session.user.id);
      const { abs, rel } = resolveWorkspacePath(input.path, root);
      assertMutablePath(rel, root);
      await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true, root });
      try {
        if (input.type === 'directory') {
          await mkdir(abs, { recursive: false });
        } else {
          await mkdir(path.dirname(abs), { recursive: true });
          await writeFile(abs, '', { encoding: 'utf8', flag: 'wx' });
        }
      } catch (error) {
        throw fsError(error, rel);
      }
      return { path: rel };
    }),

  rename: hostProcedure
    .input(z.object({ from: pathInput, to: pathInput }))
    .mutation(async ({ ctx, input }) => {
      const host = await effectiveHost(ctx.session.user.id);
      if (host.kind === 'ssh') return remoteRename(host, input.from, input.to);
      const root = await activeRepoRoot(ctx.session.user.id);
      const from = resolveWorkspacePath(input.from, root);
      const to = resolveWorkspacePath(input.to, root);
      if (!from.rel || !to.rel) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot rename the project root' });
      }
      assertMutablePath(from.rel, root);
      assertMutablePath(to.rel, root);
      await assertWorkspacePathAllowed(from.abs, { allowFinalSymlink: true, root });
      await assertWorkspacePathAllowed(to.abs, { forbidInternalDirs: true, root });
      try {
        await stat(from.abs);
        const destinationExists = await stat(to.abs).then(
          () => true,
          (error: unknown) => {
            ignoreCaughtError(
              'rename in mutation procedures',
              error,
              'absent or unreadable path is the expected probe outcome',
            );
            return false;
          },
        );
        if (destinationExists) {
          throw new TRPCError({ code: 'CONFLICT', message: `Already exists: ${to.rel}` });
        }
        await mkdir(path.dirname(to.abs), { recursive: true });
        await rename(from.abs, to.abs);
      } catch (error) {
        throw fsError(error, from.rel);
      }
      return { path: to.rel };
    }),

  /**
   * Delete moves the payload to the account trash (UX §12) and
   * returns its entry id for undo; retention purge runs opportunistically.
   * SSH hosts keep the remote delete (no trash store on the far side).
   */
  delete: hostProcedure.input(z.object({ path: pathInput })).mutation(async ({ ctx, input }) => {
    const host = await effectiveHost(ctx.session.user.id);
    if (host.kind === 'ssh') {
      const result = await remoteDelete(host, input.path);
      return { ...result, trashId: null as string | null };
    }
    const root = await activeRepoRoot(ctx.session.user.id);
    const { abs, rel } = resolveWorkspacePath(input.path, root);
    if (!rel) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot delete the project root' });
    }
    assertMutablePath(rel, root);
    await assertWorkspacePathAllowed(abs, {
      forbidInternalDirs: true,
      allowFinalSymlink: true,
      root,
    });
    try {
      await stat(abs);
      await purgeExpiredTrash(ctx.session.user.id).catch((error: unknown) => {
        reportCaughtError('delete in mutation procedures', error);
        return 0;
      });
      const meta = await moveToTrash({
        userId: ctx.session.user.id,
        absPath: abs,
        originalPath: rel,
        repoRoot: root,
        origin: 'delete',
      });
      return { path: rel, trashId: meta.id as string | null };
    } catch (error) {
      throw fsError(error, rel);
    }
  }),

  /** Trash contents for this account, expired entries purged first. */
  trashList: hostProcedure.query(async ({ ctx }) => {
    await purgeExpiredTrash(ctx.session.user.id).catch((error: unknown) => {
      reportCaughtError('trash list in mutation procedures', error);
      return 0;
    });
    const entries = await readTrashEntries(ctx.session.user.id);
    return {
      entries: entries.map(({ id, originalPath, deletedAt, origin, kind }) => ({
        id,
        originalPath,
        deletedAt,
        origin,
        kind,
      })),
    };
  }),

  /** Undo a trash entry back to its original path. */
  trashRestore: hostProcedure
    .input(z.object({ id: z.string().max(64), overwrite: z.boolean().optional() }))
    .mutation(async ({ ctx, input }) =>
      restoreTrashEntry(ctx.session.user.id, input.id, { overwrite: input.overwrite }),
    ),

  /** Copy a file/directory (clipboard paste). Destination must not exist. */
  copy: hostProcedure
    .input(z.object({ from: pathInput, to: pathInput }))
    .mutation(async ({ ctx, input }) => {
      const host = await effectiveHost(ctx.session.user.id);
      if (host.kind === 'ssh') return remoteCopy(host, input.from, input.to);
      const root = await activeRepoRoot(ctx.session.user.id);
      const from = resolveWorkspacePath(input.from, root);
      const to = resolveWorkspacePath(input.to, root);
      if (!from.rel || !to.rel) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot copy the project root' });
      }
      assertMutablePath(from.rel, root);
      assertMutablePath(to.rel, root);
      await assertWorkspacePathAllowed(from.abs, { root });
      await assertWorkspacePathAllowed(to.abs, { forbidInternalDirs: true, root });
      try {
        await stat(from.abs);
        const destinationExists = await stat(to.abs).then(
          () => true,
          (error: unknown) => {
            ignoreCaughtError(
              'copy in mutation procedures',
              error,
              'absent or unreadable path is the expected probe outcome',
            );
            return false;
          },
        );
        if (destinationExists) {
          throw new TRPCError({ code: 'CONFLICT', message: `Already exists: ${to.rel}` });
        }
        await mkdir(path.dirname(to.abs), { recursive: true });
        await cp(from.abs, to.abs, {
          recursive: true,
          errorOnExist: true,
          force: false,
          filter: (source) => {
            const name = path.basename(source);
            const sourceRel = path.relative(root, source).split(path.sep).join('/');
            return (
              !isEnvFile(name) &&
              name !== '.git' &&
              name !== '.postgres-data' &&
              !isInternalWorkspacePath(sourceRel, root)
            );
          },
        });
      } catch (error) {
        throw fsError(error, from.rel);
      }
      return { path: to.rel };
    }),

  /** Write binary content (clipboard paste of OS files/images), base64. */
  upload: hostProcedure
    .input(
      z.object({
        path: pathInput,
        dataBase64: z.string().max(14_000_000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const root = await activeRepoRoot(ctx.session.user.id);
      const { abs, rel } = resolveWorkspacePath(input.path, root);
      assertMutablePath(rel, root);
      await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true, root });
      let buffer: Buffer;
      try {
        buffer = decodeBase64WithCap(input.dataBase64, 10 * 1024 * 1024);
      } catch {
        throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'File exceeds 10 MB' });
      }
      const host = await effectiveHost(ctx.session.user.id);
      if (host.kind === 'ssh')
        return remoteUpload(host, input.path, input.dataBase64, buffer.length);
      try {
        const exists = await stat(abs).then(
          () => true,
          (error: unknown) => {
            ignoreCaughtError(
              'upload in mutation procedures',
              error,
              'absent or unreadable path is the expected probe outcome',
            );
            return false;
          },
        );
        if (exists) {
          throw new TRPCError({ code: 'CONFLICT', message: `Already exists: ${rel}` });
        }
        await mkdir(path.dirname(abs), { recursive: true });
        await writeFile(abs, buffer, { flag: 'wx' });
      } catch (error) {
        throw fsError(error, rel);
      }
      return { path: rel, bytes: buffer.length };
    }),
};
