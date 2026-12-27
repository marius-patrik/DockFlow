import { execFile } from 'node:child_process';
import type { Dirent } from 'node:fs';
import { cp, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { rgPath } from '@vscode/ripgrep';
import { z } from 'zod';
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
    '--no-follow',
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

async function searchFiles(query: string, root: string): Promise<SearchResult[]> {
  const results: SearchResult[] = [];
  const needle = query.toLowerCase();

  // Filename matches first.
  const fileList = await runRipgrep(['--files', '--hidden', ...rgExclusions(root)], root);
  for (const file of fileList.split('\n')) {
    if (results.length >= FILENAME_CAP) break;
    if (!file || isEnvFile(file) || isInternalWorkspacePath(file, root)) continue;
    if (file.toLowerCase().includes(needle)) {
      results.push({ path: file, line: null, preview: file });
    }
  }

  // Then content matches (fixed string, smart-case), filling up to the cap.
  if (results.length < SEARCH_CAP) {
    const output = await runRipgrep(
      [
        '--json',
        '--hidden',
        '--fixed-strings',
        '--smart-case',
        '--max-count',
        '5',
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
      if (results.length >= SEARCH_CAP) break;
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
      const preview = (parsed.data?.lines?.text ?? '').trim().slice(0, 200);
      results.push({
        path: filePath,
        line: parsed.data?.line_number ?? null,
        preview,
      });
    }
  }

  return results;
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
    .input(z.object({ query: z.string().trim().min(1).max(200) }))
    .query(async ({ ctx, input }) => {
      try {
        const host = await effectiveHost(ctx.session.user.id);
        if (host.kind === 'ssh') return { results: await remoteSearch(host, input.query) };
        const root = await activeRepoRoot(ctx.session.user.id);
        return { results: await searchFiles(input.query, root) };
      } catch (error) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: error instanceof Error ? `Search failed: ${error.message}` : 'Search failed',
        });
      }
    }),
});
