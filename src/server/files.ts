import { execFile } from 'node:child_process';
import type { Dirent } from 'node:fs';
import {
  cp,
  mkdir,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { rgPath } from '@vscode/ripgrep';
import { z } from 'zod';
import { protectedProcedure, t } from './procedure';

const ROOT = process.cwd();
const IGNORED_NAMES = new Set(['node_modules', '.git', '.postgres-data', 'dist']);
const MAX_READ_BYTES = 1024 * 1024;
const SEARCH_CAP = 50;
const FILENAME_CAP = 20;

let rootRealPath: Promise<string> | undefined;
function getRootRealPath(): Promise<string> {
  rootRealPath ??= realpath(ROOT).catch(() => ROOT);
  return rootRealPath;
}

function isEnvFile(relativePath: string): boolean {
  const base = path.posix.basename(relativePath);
  return (base === '.env' || base.startsWith('.env.')) && base !== '.env.example';
}

interface SafePath {
  /** Absolute filesystem path. */
  abs: string;
  /** Path relative to the project root, POSIX separators, '' for the root. */
  rel: string;
}

/**
 * Resolve a client-supplied path against the project root, rejecting
 * absolute paths and anything that escapes the root via `..`.
 */
function resolveSafePath(input: string): SafePath {
  if (input.includes('\0')) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid path' });
  }
  if (path.isAbsolute(input) || /^[a-zA-Z]:[\\/]/.test(input)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Absolute paths are not allowed' });
  }
  const abs = path.resolve(ROOT, input);
  if (abs !== ROOT && !abs.startsWith(ROOT + path.sep)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Path escapes the project root' });
  }
  const rel = path.relative(ROOT, abs).split(path.sep).join('/');
  return { abs, rel };
}

function assertNotEnvFile(rel: string): void {
  if (isEnvFile(rel)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Environment files are not accessible through the file explorer',
    });
  }
}

/** Refuse mutations inside VCS/database internals. */
function assertMutable(rel: string): void {
  const segments = rel.split('/');
  if (segments.includes('.git') || segments.includes('.postgres-data')) {
    throw new TRPCError({ code: 'FORBIDDEN', message: `Refusing to modify ${rel}` });
  }
}

/**
 * Guard against symlinks pointing outside the project root. Checks the
 * deepest existing ancestor of `abs` (the path itself when it exists).
 */
async function assertRealPathInside(abs: string): Promise<void> {
  const root = await getRootRealPath();
  let current = abs;
  for (;;) {
    try {
      const real = await realpath(current);
      if (real !== root && !real.startsWith(root + path.sep)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Path resolves outside the project root',
        });
      }
      return;
    } catch (error) {
      if (error instanceof TRPCError) throw error;
      const parent = path.dirname(current);
      if (parent === current) return;
      current = parent;
    }
  }
}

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

function runRipgrep(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      rgPath,
      args,
      { cwd: ROOT, maxBuffer: 16 * 1024 * 1024, timeout: 30_000 },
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

const RG_EXCLUSIONS = [
  '-g',
  '!node_modules',
  '-g',
  '!.git',
  '-g',
  '!.postgres-data',
  '-g',
  '!dist',
  '-g',
  '!.env',
  // Note: no '.env.example' whitelist glob — in ripgrep a positive glob
  // restricts results to only matching files. Search therefore skips
  // .env.example too; it remains readable via files.read.
  '-g',
  '!.env.*',
];

interface SearchResult {
  path: string;
  line: number | null;
  preview: string;
}

async function searchFiles(query: string): Promise<SearchResult[]> {
  const results: SearchResult[] = [];
  const needle = query.toLowerCase();

  // Filename matches first.
  const fileList = await runRipgrep(['--files', '--hidden', ...RG_EXCLUSIONS]);
  for (const file of fileList.split('\n')) {
    if (results.length >= FILENAME_CAP) break;
    if (!file || isEnvFile(file)) continue;
    if (file.toLowerCase().includes(needle)) {
      results.push({ path: file, line: null, preview: file });
    }
  }

  // Then content matches (fixed string, smart-case), filling up to the cap.
  if (results.length < SEARCH_CAP) {
    const output = await runRipgrep([
      '--json',
      '--hidden',
      '--fixed-strings',
      '--smart-case',
      '--max-count',
      '5',
      '--max-filesize',
      '1M',
      ...RG_EXCLUSIONS,
      '-e',
      query,
      '--',
      '.',
    ]);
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
      if (!filePath || isEnvFile(filePath)) continue;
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

export const filesRouter = t.router({
  list: protectedProcedure
    .input(z.object({ path: z.string().max(1024).optional() }).optional())
    .query(async ({ input }) => {
      const { abs, rel } = resolveSafePath(input?.path ?? '');
      await assertRealPathInside(abs);
      let dirents: Dirent[];
      try {
        dirents = await readdir(abs, { withFileTypes: true });
      } catch (error) {
        throw fsError(error, rel);
      }
      const entries = await Promise.all(
        dirents
          .filter((dirent) => !IGNORED_NAMES.has(dirent.name) && !isEnvFile(dirent.name))
          .map(async (dirent) => {
            const entryRel = rel ? `${rel}/${dirent.name}` : dirent.name;
            try {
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

  read: protectedProcedure.input(z.object({ path: pathInput })).query(async ({ input }) => {
    const { abs, rel } = resolveSafePath(input.path);
    assertNotEnvFile(rel);
    await assertRealPathInside(abs);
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
    if (buffer.subarray(0, 8192).includes(0)) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: `Binary file: ${rel}` });
    }
    return { path: rel, content: buffer.toString('utf8'), language: languageForFile(rel) };
  }),

  write: protectedProcedure
    .input(z.object({ path: pathInput, content: z.string().max(2_000_000) }))
    .mutation(async ({ input }) => {
      const { abs, rel } = resolveSafePath(input.path);
      assertNotEnvFile(rel);
      assertMutable(rel);
      await assertRealPathInside(abs);
      try {
        await mkdir(path.dirname(abs), { recursive: true });
        await writeFile(abs, input.content, 'utf8');
      } catch (error) {
        throw fsError(error, rel);
      }
      return { path: rel, bytes: Buffer.byteLength(input.content, 'utf8') };
    }),

  create: protectedProcedure
    .input(z.object({ path: pathInput, type: z.enum(['file', 'directory']) }))
    .mutation(async ({ input }) => {
      const { abs, rel } = resolveSafePath(input.path);
      assertNotEnvFile(rel);
      assertMutable(rel);
      await assertRealPathInside(abs);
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

  rename: protectedProcedure
    .input(z.object({ from: pathInput, to: pathInput }))
    .mutation(async ({ input }) => {
      const from = resolveSafePath(input.from);
      const to = resolveSafePath(input.to);
      if (!from.rel || !to.rel) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot rename the project root' });
      }
      assertNotEnvFile(from.rel);
      assertNotEnvFile(to.rel);
      assertMutable(from.rel);
      assertMutable(to.rel);
      await assertRealPathInside(from.abs);
      await assertRealPathInside(to.abs);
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

  delete: protectedProcedure.input(z.object({ path: pathInput })).mutation(async ({ input }) => {
    const { abs, rel } = resolveSafePath(input.path);
    if (!rel) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot delete the project root' });
    }
    assertNotEnvFile(rel);
    assertMutable(rel);
    await assertRealPathInside(abs);
    try {
      await stat(abs);
      await rm(abs, { recursive: true, force: false });
    } catch (error) {
      throw fsError(error, rel);
    }
    return { path: rel };
  }),

  /** Copy a file/directory (clipboard paste). Destination must not exist. */
  copy: protectedProcedure
    .input(z.object({ from: pathInput, to: pathInput }))
    .mutation(async ({ input }) => {
      const from = resolveSafePath(input.from);
      const to = resolveSafePath(input.to);
      if (!from.rel || !to.rel) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot copy the project root' });
      }
      assertNotEnvFile(from.rel);
      assertNotEnvFile(to.rel);
      assertMutable(from.rel);
      assertMutable(to.rel);
      await assertRealPathInside(from.abs);
      await assertRealPathInside(to.abs);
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
        await cp(from.abs, to.abs, { recursive: true, errorOnExist: true, force: false });
      } catch (error) {
        throw fsError(error, from.rel);
      }
      return { path: to.rel };
    }),

  /** Write binary content (clipboard paste of OS files/images), base64. */
  upload: protectedProcedure
    .input(
      z.object({
        path: pathInput,
        dataBase64: z.string().max(14_000_000),
      }),
    )
    .mutation(async ({ input }) => {
      const { abs, rel } = resolveSafePath(input.path);
      assertNotEnvFile(rel);
      assertMutable(rel);
      await assertRealPathInside(abs);
      const buffer = Buffer.from(input.dataBase64, 'base64');
      if (buffer.length > 10 * 1024 * 1024) {
        throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'File exceeds 10 MB' });
      }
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

  search: protectedProcedure
    .input(z.object({ query: z.string().trim().min(1).max(200) }))
    .query(async ({ input }) => {
      try {
        return { results: await searchFiles(input.query) };
      } catch (error) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: error instanceof Error ? `Search failed: ${error.message}` : 'Search failed',
        });
      }
    }),
});
