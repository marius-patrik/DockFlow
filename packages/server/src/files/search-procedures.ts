import { readFile, stat, writeFile } from 'node:fs/promises';
import { applyReplacement } from '@dockflow/plugin-explorer/functions/workspace-search/apply-replacement';
import { applyReplacementOnLine } from '@dockflow/plugin-explorer/functions/workspace-search/apply-replacement-on-line';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { activeRepoRoot } from '../active-repo-root';
import { assertWorkspacePathAllowed } from '../assert-workspace-path-allowed';
import { decodeFileBuffer } from '../decode-file-buffer';
import { detectFileEncoding } from '../detect-file-encoding';
import { encodeFileContent } from '../encode-file-content';
import { effectiveHost } from '../hosts/effective-host';
import { remoteRead } from '../hosts/remote-read';
import { remoteSearch } from '../hosts/remote-search';
import { remoteWrite } from '../hosts/remote-write';
import { isEnvFile } from '../is-env-file';
import { hostProcedure } from '../procedure';
import { resolveWorkspacePath } from '../resolve-workspace-path';
import { assertMutablePath } from './assert-mutable-path';
import { MAX_READ_BYTES } from './files-constants';
import { pathInput, searchOptionsInput } from './files-inputs';
import { searchFiles } from './search-files';

export const searchProcedures = {
  search: hostProcedure
    .input(
      z.object({
        query: z.string().trim().min(1).max(200),
        options: searchOptionsInput.optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      try {
        const host = await effectiveHost(ctx.session.user.id);
        if (host.kind === 'ssh') {
          return {
            results: await remoteSearch(host, input.query, input.options),
            truncated: false,
          };
        }
        const root = await activeRepoRoot(ctx.session.user.id);
        return await searchFiles(input.query, root, input.options);
      } catch (error) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: error instanceof Error ? `Search failed: ${error.message}` : 'Search failed',
        });
      }
    }),

  /**
   * Replace across the workspace (Search view). Dry-run returns the
   * per-file preview counts; a real run writes through the same path
   * guards as files.write. `paths` restricts to those files (dismissed
   * matches/files are simply not sent).
   */
  replaceInFiles: hostProcedure
    .input(
      z.object({
        query: z.string().min(1).max(200),
        replacement: z.string().max(2000),
        options: searchOptionsInput.optional(),
        paths: z.array(pathInput).max(500).optional(),
        dryRun: z.boolean().optional(),
        /** Replace only on this line of this file (replace-single). */
        single: z
          .object({ path: pathInput, line: z.number().int().min(1).max(1_000_000) })
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const options = input.options ?? {};
      // Validate the regex before touching anything.
      try {
        applyReplacement('', input.query, input.replacement, options);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message:
            error instanceof Error
              ? `Invalid search pattern: ${error.message}`
              : 'Invalid search pattern',
        });
      }
      const host = await effectiveHost(ctx.session.user.id);
      let candidatePaths = input.single ? [input.single.path] : input.paths;
      if (!candidatePaths) {
        const found =
          host.kind === 'ssh'
            ? await remoteSearch(host, input.query, { ...options, maxResults: 2000 })
            : (
                await searchFiles(input.query, await activeRepoRoot(ctx.session.user.id), {
                  ...options,
                  maxResults: 2000,
                })
              ).results;
        candidatePaths = [
          ...new Set(found.filter((r) => r.line !== null).map((r) => r.path)),
        ].slice(0, 500);
      }
      const files: { path: string; count: number }[] = [];
      let total = 0;
      for (const rel of candidatePaths) {
        if (isEnvFile(rel)) continue;
        try {
          let content: string;
          let writeBack: (next: string) => Promise<void>;
          if (host.kind === 'ssh') {
            const read = await remoteRead(host, rel);
            content = read.content;
            writeBack = async (next) => {
              await remoteWrite(host, rel, next, read.encoding);
            };
          } else {
            const root = await activeRepoRoot(ctx.session.user.id);
            const resolved = resolveWorkspacePath(rel, root);
            assertMutablePath(resolved.rel, root);
            await assertWorkspacePathAllowed(resolved.abs, { root });
            const info = await stat(resolved.abs);
            if (info.isDirectory() || info.size > MAX_READ_BYTES) continue;
            const buffer = await readFile(resolved.abs);
            const encoding = detectFileEncoding(buffer);
            content = decodeFileBuffer(buffer, encoding);
            if (content.slice(0, 8192).includes('\0')) continue;
            writeBack = async (next) => {
              await writeFile(resolved.abs, encodeFileContent(next, encoding));
            };
          }
          const replaced = input.single
            ? applyReplacementOnLine(
                content,
                input.single.line,
                input.query,
                input.replacement,
                options,
              )
            : applyReplacement(content, input.query, input.replacement, options);
          if (replaced.count === 0) continue;
          if (!input.dryRun) await writeBack(replaced.content);
          files.push({ path: rel, count: replaced.count });
          total += replaced.count;
        } catch {
          // Vanished/binary/forbidden files are skipped, never fatal.
        }
      }
      return { files, total, dryRun: input.dryRun === true };
    }),
};
