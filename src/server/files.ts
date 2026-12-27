import { execFile } from 'node:child_process';
import type { Dirent } from 'node:fs';
import { cp, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { rgPath } from '@vscode/ripgrep';
import { z } from 'zod';
import { applyReplacement } from '../lib/workspace-search/apply-replacement';
import { applyReplacementOnLine } from '../lib/workspace-search/apply-replacement-on-line';
import { parseGlobList } from '../lib/workspace-search/parse-glob-list';
import type { WorkspaceSearchOptions } from '../lib/workspace-search/search-options';
import { activeRepoRoot } from './active-repo';
import { decodeBase64WithCap } from './decode-base64-with-cap';
import {
  decodeFileBuffer,
  detectFileEncoding,
  encodeFileContent,
  FILE_ENCODINGS,
} from './file-encoding';
import { effectiveHost } from './hosts/effective-host';
import {
  remoteCopy,
  remoteCreate,
  remoteDelete,
  remoteList,
  remoteRead,
  remoteRename,
  remoteSearch,
  remoteUpload,
  remoteWrite,
} from './hosts/remote-files';
import { hostProcedure, t } from './procedure';
import {
  assertWorkspacePathAllowed,
  isEnvFile,
  isInternalWorkspacePath,
  resolvesToForbiddenWorkspacePath,
  resolveWorkspacePath,
  WORKSPACE_ROOT,
} from './workspace-path';

const IGNORED_NAMES = new Set(['node_modules', '.git', '.postgres-data', 'dist']);
const isIgnoredName = (name: string) => IGNORED_NAMES.has(name) || name.startsWith('.venv');
const MAX_READ_BYTES = 1024 * 1024;
const SEARCH_CAP = 50;
const FILENAME_CAP = 20;

function fsError(error: unknown, rel: string): TRPCError {
  if (error instanceof TRPCError) return error;
  const code = (error as NodeJS.ErrnoException)?.code;
  switch (code) {
    case 'ENOENT':
      return new TRPCError({ code: 'NOT_FOUND', message: `Not found: ${rel || '.'}` });
    case 'EEXIST':
      return new TRPCError({ code: 'CONFLICT', message: `Already exists: ${rel}` });
    case 'EISDIR':
      return new TRPCError({ code: 'BAD_REQUEST', message: `Is a directory: ${rel}` });
    case 'ENOTDIR':
      return new TRPCError({ code: 'BAD_REQUEST', message: `Not a directory: ${rel}` });
    case 'EACCES':
    case 'EPERM':
      return new TRPCError({ code: 'FORBIDDEN', message: `Permission denied: ${rel}` });
    default:
      return new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: error instanceof Error ? error.message : `Filesystem error on ${rel}`,
      });
  }
}

const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescriptreact',
  mts: 'typescript',
  cts: 'typescript',
  js: 'javascript',
  jsx: 'javascriptreact',
  mjs: 'javascript',
  cjs: 'javascript',
  json: 'json',
  jsonc: 'json',
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'scss',
  less: 'less',
  md: 'markdown',
  mdx: 'markdown',
  rs: 'rust',
  toml: 'toml',
  yaml: 'yaml',
  yml: 'yaml',
  sh: 'shell',
  bash: 'shell',
  zsh: 'shell',
  sql: 'sql',
  py: 'python',
  go: 'go',
  java: 'java',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  hpp: 'cpp',
  cs: 'csharp',
  rb: 'ruby',
  php: 'php',
  swift: 'swift',
  kt: 'kotlin',
  xml: 'xml',
  svg: 'xml',
  env: 'dotenv',
  example: 'dotenv',
  gitignore: 'ignore',
  dockerignore: 'ignore',
  txt: 'plaintext',
};

function languageForFile(rel: string): string {
  const base = path.posix.basename(rel);
  if (base === 'Dockerfile') return 'dockerfile';
  if (base === '.gitignore' || base === '.dockerignore') return 'ignore';
  if (base === '.env.example') return 'dotenv';
  const ext = path.posix.extname(base).slice(1).toLowerCase();
  return LANGUAGE_BY_EXTENSION[ext] ?? 'plaintext';
}

const pathInput = z.string().min(1).max(1024);

function runRipgrep(args: string[], root: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      rgPath,
      args,
      { cwd: root, maxBuffer: 16 * 1024 * 1024, timeout: 30_000 },
      (error, stdout) => {
        // ripgrep exits 1 when there are no matches; that is not an error.
        if (error && (error as { code?: number | string }).code !== 1 && stdout === '') {
          reject(error);
          return;
        }
        resolve(stdout);
      },
    );
  });
}

function rgExclusions(root: string): string[] {
  return [
    '-g',
    '!node_modules',
    '-g',
    '!.git',
    '-g',
    '!.postgres-data',
    // data/ is app-internal only in the Dockflow root.
    ...(root === WORKSPACE_ROOT ? ['-g', '!/data/**'] : []),
    '-g',
    '!dist',
    '-g',
    '!.venv*',
    '-g',
    '!.env',
    // Note: no '.env.example' whitelist glob — in ripgrep a positive glob
    // restricts results to only matching files. Search therefore skips
    // .env.example too; it remains readable via files.read.
    '-g',
    '!.env.*',
  ];
}

interface SearchResult {
  path: string;
  line: number | null;
  preview: string;
}

const searchOptionsInput = z.object({
  caseSensitive: z.boolean().optional(),
  wholeWord: z.boolean().optional(),
  regex: z.boolean().optional(),
  include: z.string().max(500).optional(),
  exclude: z.string().max(500).optional(),
  useIgnoreFiles: z.boolean().optional(),
  followSymlinks: z.boolean().optional(),
  maxResults: z.number().int().min(1).max(2000).optional(),
});

function rgOptionArgs(options: WorkspaceSearchOptions): string[] {
  return [
    ...(options.regex ? [] : ['--fixed-strings']),
    options.caseSensitive ? '--case-sensitive' : '--ignore-case',
    ...(options.wholeWord ? ['--word-regexp'] : []),
    ...(options.useIgnoreFiles === false ? ['--no-ignore'] : []),
    options.followSymlinks ? '--follow' : '--no-follow',
    ...parseGlobList(options.include).flatMap((glob) => ['-g', glob]),
    ...parseGlobList(options.exclude).flatMap((glob) => ['-g', `!${glob}`]),
  ];
}

async function searchFiles(
  query: string,
  root: string,
  options: WorkspaceSearchOptions = {},
): Promise<{ results: SearchResult[]; truncated: boolean }> {
  const cap = options.maxResults ?? SEARCH_CAP;
  const results: SearchResult[] = [];
  const needle = options.caseSensitive ? query : query.toLowerCase();
  let truncated = false;

  // Filename matches first (plain substring; content options apply below).
  const fileList = await runRipgrep(
    [
      '--files',
      '--hidden',
      ...(options.useIgnoreFiles === false ? ['--no-ignore'] : []),
      options.followSymlinks ? '--follow' : '--no-follow',
      ...parseGlobList(options.include).flatMap((glob) => ['-g', glob]),
      ...parseGlobList(options.exclude).flatMap((glob) => ['-g', `!${glob}`]),
      ...rgExclusions(root),
    ],
    root,
  );
  for (const file of fileList.split('\n')) {
    if (results.length >= Math.min(FILENAME_CAP, cap)) break;
    if (!file || isEnvFile(file) || isInternalWorkspacePath(file, root)) continue;
    const haystack = options.caseSensitive ? file : file.toLowerCase();
    if (haystack.includes(needle)) {
      results.push({ path: file, line: null, preview: file });
    }
  }

  // Then content matches, filling up to the cap.
  if (results.length < cap) {
    const output = await runRipgrep(
      [
        '--json',
        '--hidden',
        ...rgOptionArgs(options),
        '--max-count',
        '20',
        '--max-filesize',
        '1M',
        ...rgExclusions(root),
        '-e',
        query,
        '--',
        '.',
      ],
      root,
    );
    for (const line of output.split('\n')) {
      if (!line) continue;
      let parsed: {
        type?: string;
        data?: {
          path?: { text?: string };
          lines?: { text?: string };
          line_number?: number;
        };
      };
      try {
        parsed = JSON.parse(line);
      } catch {
        continue;
      }
      if (parsed.type !== 'match') continue;
      const filePath = parsed.data?.path?.text?.replace(/^\.\//, '');
      if (!filePath || isEnvFile(filePath) || isInternalWorkspacePath(filePath, root)) continue;
      if (results.length >= cap) {
        truncated = true;
        break;
      }
      const preview = (parsed.data?.lines?.text ?? '').trim().slice(0, 200);
      results.push({
        path: filePath,
        line: parsed.data?.line_number ?? null,
        preview,
      });
    }
  }

  return { results, truncated };
}

/**
 * Mutations never touch the project root, env files, or app-internal
 * directories (`data/` incl. the gh hosts.yml tokens, `.git/`,
 * `.postgres-data/`). resolveWorkspacePath already refuses the latter
 * two; this is the explicit mutation-side guard.
 */
function assertMutable(rel: string, root: string): void {
  if (!rel || isEnvFile(rel) || isInternalWorkspacePath(rel, root)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'This path is not mutable through the file explorer',
    });
  }
}

export const filesRouter = t.router({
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
    .query(async ({ ctx, input }) => {
      const host = await effectiveHost(ctx.session.user.id);
      if (host.kind === 'ssh') {
        const result = await remoteRead(host, input.path, input.encoding);
        return { ...result, language: languageForFile(result.path) };
      }
      const root = await activeRepoRoot(ctx.session.user.id);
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
    }),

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
      assertMutable(rel, root);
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
      assertMutable(rel, root);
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
      assertMutable(from.rel, root);
      assertMutable(to.rel, root);
      await assertWorkspacePathAllowed(from.abs, { allowFinalSymlink: true, root });
      await assertWorkspacePathAllowed(to.abs, { forbidInternalDirs: true, root });
      try {
        await stat(from.abs);
        const destinationExists = await stat(to.abs).then(
          () => true,
          () => false,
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

  delete: hostProcedure.input(z.object({ path: pathInput })).mutation(async ({ ctx, input }) => {
    const host = await effectiveHost(ctx.session.user.id);
    if (host.kind === 'ssh') return remoteDelete(host, input.path);
    const root = await activeRepoRoot(ctx.session.user.id);
    const { abs, rel } = resolveWorkspacePath(input.path, root);
    if (!rel) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot delete the project root' });
    }
    assertMutable(rel, root);
    await assertWorkspacePathAllowed(abs, {
      forbidInternalDirs: true,
      allowFinalSymlink: true,
      root,
    });
    try {
      await stat(abs);
      await rm(abs, { recursive: true, force: false });
    } catch (error) {
      throw fsError(error, rel);
    }
    return { path: rel };
  }),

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
      assertMutable(from.rel, root);
      assertMutable(to.rel, root);
      await assertWorkspacePathAllowed(from.abs, { root });
      await assertWorkspacePathAllowed(to.abs, { forbidInternalDirs: true, root });
      try {
        await stat(from.abs);
        const destinationExists = await stat(to.abs).then(
          () => true,
          () => false,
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
      assertMutable(rel, root);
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
          () => false,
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
            assertMutable(resolved.rel, root);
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
});
