import { mkdir, open, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  captionStatus,
  cuesToFormat,
  cuesToVtt,
  decodeSubtitleBytes,
  detectSubtitleFormat,
  isSubtitleFileName,
  mergeProviderCredentials,
  normalizeLanguage,
  openSubtitlesHash,
  type ProviderCredentials,
  type ProviderSubtitleResult,
  parseSubtitleText,
  providerConfigStatus,
  rankAutoLoadCandidates,
  rankProviderResults,
  resolveProviderCredentials,
  SUBTITLE_CHARSETS,
  validateCues,
} from '@dockflow/client/lib/video-subtitles';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { hostProcedure, protectedProcedure } from './procedure';
import { assertWorkspacePathAllowed, resolveWorkspacePath } from './workspace-path';

/**
 * Video slice 10 (parity §7 Subtitles & Captions): external subtitle
 * files in every common format with legacy-encoding detection +
 * override, auto-load beside the media file, embedded-track extract,
 * save-alongside (host-gated), CC/teletext/font status, and
 * OpenSubtitles-class provider search/download by movie hash.
 * Credentials are a per-account user setting (subtitleProviderSet,
 * stored server-side only, never returned); OPENSUBTITLES_API_KEY /
 * OPENSUBTITLES_USERNAME / OPENSUBTITLES_PASSWORD in .env remain a
 * server fallback. Without either, procedures say so plainly instead
 * of faking results. No key is hardcoded. Auto-MCP via video.*.
 */

const FFMPEG = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';
const MAX_SUBTITLE_BYTES = 8 * 1024 * 1024;
const MAX_CUES = 20000;

async function run(command: string[], timeoutMs: number) {
  const proc = Bun.spawn(command, { stdout: 'pipe', stderr: 'pipe' });
  const timer = setTimeout(() => proc.kill(), timeoutMs);
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  clearTimeout(timer);
  return { code, stdout, stderr };
}

async function guardedFile(input: string) {
  const { abs, rel } = resolveWorkspacePath(input);
  await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
  const info = await stat(abs).catch(() => null);
  if (!info?.isFile())
    throw new TRPCError({ code: 'NOT_FOUND', message: `File not found: ${input}` });
  return { abs, rel, size: info.size };
}

async function loadSubtitleFile(abs: string, rel: string, charset: string | null, fps: number) {
  const bytes = new Uint8Array(await readFile(abs));
  if (bytes.byteLength > MAX_SUBTITLE_BYTES)
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Subtitle file is too large.' });
  const decoded = decodeSubtitleBytes(bytes, charset);
  const format = detectSubtitleFormat(rel, decoded.text);
  if (!format)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Unrecognised subtitle format: ${rel} (SRT, VTT, ASS/SSA, SUB, SBV, TTML, MPL2 supported).`,
    });
  const cues = parseSubtitleText(decoded.text, format, { fps }).slice(0, MAX_CUES);
  if (cues.length === 0)
    throw new TRPCError({ code: 'BAD_REQUEST', message: `No cues parsed from ${rel}.` });
  return { format, charset: decoded.charset, detectedCharset: decoded.detected, cues };
}

async function movieHash(abs: string, size: number): Promise<string> {
  const handle = await open(abs, 'r');
  try {
    const chunk = 65536;
    const head = new Uint8Array(chunk);
    const tail = new Uint8Array(chunk);
    await handle.read(head, 0, chunk, 0);
    await handle.read(tail, 0, chunk, Math.max(0, size - chunk));
    return openSubtitlesHash(size, head, tail);
  } finally {
    await handle.close();
  }
}

const cueInput = z.object({
  startSec: z.number().min(0).max(86400),
  endSec: z.number().min(0).max(86400),
  text: z.string().max(2000),
});

function envCredentials(): ProviderCredentials {
  return {
    apiKey: process.env.OPENSUBTITLES_API_KEY ?? null,
    username: process.env.OPENSUBTITLES_USERNAME ?? null,
    password: process.env.OPENSUBTITLES_PASSWORD ?? null,
  };
}

/**
 * Per-account provider credentials live server-side only (same pattern
 * as the parental PIN file): data/video-subtitle-provider/<user>.json,
 * mode 0600, never returned by any procedure — status booleans only.
 * Deliberately NOT a settings.yaml key: secrets must not ride the
 * synced/plaintext settings system.
 */
function providerFile(userId: string): string {
  const safe = userId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(process.cwd(), 'data', 'video-subtitle-provider', `${safe}.json`);
}

async function readUserCredentials(userId: string): Promise<ProviderCredentials> {
  try {
    const parsed = JSON.parse(await readFile(providerFile(userId), 'utf8')) as Partial<
      Record<keyof ProviderCredentials, unknown>
    >;
    return mergeProviderCredentials(null, {
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : undefined,
      username: typeof parsed.username === 'string' ? parsed.username : undefined,
      password: typeof parsed.password === 'string' ? parsed.password : undefined,
    });
  } catch {
    return { apiKey: null, username: null, password: null };
  }
}

async function writeUserCredentials(userId: string, credentials: ProviderCredentials) {
  const file = providerFile(userId);
  if (!credentials.apiKey && !credentials.username && !credentials.password) {
    await rm(file, { force: true });
    return;
  }
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  await writeFile(file, JSON.stringify(credentials), { encoding: 'utf8', mode: 0o600 });
}

async function resolvedCredentials(userId: string) {
  return resolveProviderCredentials(await readUserCredentials(userId), envCredentials());
}

async function providerFetch(
  userId: string,
  pathname: string,
  init: RequestInit = {},
): Promise<Response> {
  const { apiKey: key } = await resolvedCredentials(userId);
  if (!key)
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message:
        'Subtitle provider is not configured: add your own OpenSubtitles API key in Video → Subtitles (free key from opensubtitles.com), or set OPENSUBTITLES_API_KEY on the server. Local/auto-load subtitles work without it.',
    });
  return fetch(`https://api.opensubtitles.com/api/v1${pathname}`, {
    ...init,
    headers: {
      'Api-Key': key,
      'Content-Type': 'application/json',
      'User-Agent': 'Dockflow v1.0',
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(20_000),
  });
}

export const videoSubtitleProcedures = {
  /** Load an external subtitle file (any supported format/encoding). */
  subtitleFile: hostProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        charset: z.enum(SUBTITLE_CHARSETS).nullable().default(null),
        fps: z.number().min(1).max(240).default(25),
      }),
    )
    .mutation(async ({ input }) => {
      const { abs, rel } = await guardedFile(input.path);
      if (!isSubtitleFileName(rel))
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'External subtitles must be .srt/.vtt/.ass/.ssa/.sub/.sbv/.ttml/.mpl2.',
        });
      const loaded = await loadSubtitleFile(abs, rel, input.charset, input.fps);
      return {
        path: rel,
        format: loaded.format,
        charset: loaded.charset,
        detectedCharset: loaded.detectedCharset,
        cues: loaded.cues,
        vtt: cuesToVtt(loaded.cues),
        issues: validateCues(loaded.cues).slice(0, 50),
      };
    }),

  /** Auto-load: subtitle files beside the media file, ranked. */
  subtitleAutoLoad: hostProcedure
    .input(
      z.object({
        mediaPath: z.string().min(1).max(1024),
        preferredLanguages: z.array(z.string().max(16)).max(8).default([]),
        loadBest: z.boolean().default(true),
      }),
    )
    .mutation(async ({ input }) => {
      const { abs, rel } = await guardedFile(input.mediaPath);
      const dir = path.dirname(abs);
      const names = await readdir(dir).catch(() => [] as string[]);
      const ranked = rankAutoLoadCandidates(path.basename(rel), names, input.preferredLanguages);
      const relDir = path.posix.dirname(rel);
      const candidates = ranked.map((candidate) => ({
        ...candidate,
        path: relDir === '.' ? candidate.name : `${relDir}/${candidate.name}`,
      }));
      let best:
        | (Awaited<ReturnType<typeof loadSubtitleFile>> & { path: string; vtt: string })
        | null = null;
      if (input.loadBest && candidates[0]) {
        const loaded = await loadSubtitleFile(
          path.join(dir, candidates[0].name),
          candidates[0].path,
          null,
          25,
        ).catch(() => null);
        if (loaded) best = { ...loaded, path: candidates[0].path, vtt: cuesToVtt(loaded.cues) };
      }
      return { candidates, best };
    }),

  /** Embedded subtitle/CC/teletext/font facts for a media file. */
  subtitleInfo: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .mutation(async ({ input }) => {
      const { abs, rel, size } = await guardedFile(input.path);
      const { probeFile, isBitmapSubtitle } = await import('./video');
      const probe = await probeFile(abs);
      return {
        path: rel,
        hash: await movieHash(abs, size),
        tracks: probe.streams
          .filter((s) => s.kind === 'subtitle')
          .map((s) => ({
            index: s.index,
            codec: s.codec,
            language: s.language,
            title: s.title,
            isDefault: s.isDefault,
            isForced: s.isForced,
            bitmap: isBitmapSubtitle(s.codec),
          })),
        captions: captionStatus(probe.streams),
      };
    }),

  /** Extract an embedded text subtitle track to SRT/VTT/ASS text. */
  subtitleExtract: hostProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        streamIndex: z.number().int().min(0).max(256),
        format: z.enum(['srt', 'vtt', 'ass']).default('srt'),
      }),
    )
    .mutation(async ({ input }) => {
      const { abs, rel } = await guardedFile(input.path);
      const { probeFile, isBitmapSubtitle } = await import('./video');
      const probe = await probeFile(abs);
      const stream = probe.streams.find((s) => s.index === input.streamIndex);
      if (!stream || stream.kind !== 'subtitle')
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'No such subtitle stream.' });
      if (isBitmapSubtitle(stream.codec))
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `Stream ${input.streamIndex} is bitmap (${stream.codec}); extract-to-text needs OCR — burn-in on convert instead.`,
        });
      const codec = input.format === 'vtt' ? 'webvtt' : input.format;
      const result = await run(
        [
          FFMPEG,
          '-hide_banner',
          '-loglevel',
          'error',
          '-i',
          abs,
          '-map',
          `0:${input.streamIndex}`,
          '-c:s',
          codec,
          '-f',
          codec,
          '-',
        ],
        120_000,
      );
      if (result.code !== 0 || !result.stdout.trim())
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: `Subtitle extraction failed: ${result.stderr.slice(0, 300)}`,
        });
      const name = `${path.basename(rel).replace(/\.[^.]+$/, '')}.${normalizeLanguage(stream.language) ?? 'und'}.${input.format}`;
      return { fileName: name, format: input.format, content: result.stdout };
    }),

  /** Extract embedded CEA-608/708 captions to SRT via ffmpeg subcc. */
  subtitleExtractCaptions: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .mutation(async ({ input }) => {
      const { abs } = await guardedFile(input.path);
      const escaped = abs.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'");
      const result = await run(
        [
          FFMPEG,
          '-hide_banner',
          '-loglevel',
          'error',
          '-f',
          'lavfi',
          '-i',
          `movie='${escaped}'[out0+subcc]`,
          '-map',
          '0:s:0',
          '-c:s',
          'srt',
          '-f',
          'srt',
          '-',
        ],
        300_000,
      );
      if (result.code !== 0 || !result.stdout.includes('-->'))
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message:
            'No CEA-608/708 captions could be extracted from this file (none embedded, or the codec hides them from ffmpeg).',
        });
      return { format: 'srt' as const, content: result.stdout };
    }),

  /** Save cues alongside the media file (host-gated, no silent overwrite). */
  subtitleSave: hostProcedure
    .input(
      z.object({
        mediaPath: z.string().min(1).max(1024),
        cues: z.array(cueInput).min(1).max(MAX_CUES),
        format: z.enum(['srt', 'vtt', 'ass']).default('srt'),
        language: z.string().max(16).nullable().default(null),
        overwrite: z.boolean().default(false),
      }),
    )
    .mutation(async ({ input }) => {
      const { abs, rel } = await guardedFile(input.mediaPath);
      const language = normalizeLanguage(input.language);
      const stem = path.basename(rel).replace(/\.[^.]+$/, '');
      const fileName = `${stem}${language ? `.${language}` : ''}.${input.format}`;
      const targetAbs = path.join(path.dirname(abs), fileName);
      await assertWorkspacePathAllowed(targetAbs, { forbidInternalDirs: true });
      const content = cuesToFormat(input.cues, input.format);
      try {
        await writeFile(targetAbs, content, { flag: input.overwrite ? 'w' : 'wx' });
      } catch (cause) {
        if ((cause as NodeJS.ErrnoException).code === 'EEXIST')
          throw new TRPCError({
            code: 'CONFLICT',
            message: `${fileName} already exists beside the media file; enable overwrite to replace it.`,
          });
        throw cause;
      }
      const relDir = path.posix.dirname(rel);
      return {
        path: relDir === '.' ? fileName : `${relDir}/${fileName}`,
        sizeBytes: Buffer.byteLength(content),
      };
    }),

  /** Provider search by title and/or movie hash, ranked. */
  subtitleSearch: hostProcedure
    .input(
      z.object({
        query: z.string().max(256).default(''),
        mediaPath: z.string().max(1024).nullable().default(null),
        languages: z.array(z.string().max(16)).max(8).default([]),
        preferSdh: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      let hash: string | null = null;
      if (input.mediaPath) {
        const { abs, size } = await guardedFile(input.mediaPath);
        hash = await movieHash(abs, size);
      }
      if (!input.query.trim() && !hash)
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Give a title query or a media file.',
        });
      const params = new URLSearchParams({ order_by: 'download_count', order_direction: 'desc' });
      if (input.query.trim()) params.set('query', input.query.trim());
      if (hash) params.set('moviehash', hash);
      const languages = input.languages
        .map((l) => normalizeLanguage(l))
        .filter(Boolean) as string[];
      if (languages.length) params.set('languages', languages.join(','));
      const response = await providerFetch(ctx.session.user.id, `/subtitles?${params.toString()}`);
      if (!response.ok)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: `Subtitle provider search failed (${response.status}).`,
        });
      const body = (await response.json()) as {
        data?: Array<{
          attributes?: {
            language?: string;
            release?: string;
            download_count?: number;
            ratings?: number;
            hearing_impaired?: boolean;
            foreign_parts_only?: boolean;
            moviehash_match?: boolean;
            files?: Array<{ file_id?: number }>;
          };
        }>;
      };
      const results: ProviderSubtitleResult[] = (body.data ?? [])
        .map((entry) => {
          const attrs = entry.attributes ?? {};
          return {
            fileId: attrs.files?.[0]?.file_id ?? 0,
            language: attrs.language ?? null,
            release: attrs.release ?? '',
            downloads: attrs.download_count ?? 0,
            rating: attrs.ratings ?? 0,
            hearingImpaired: attrs.hearing_impaired === true,
            foreignPartsOnly: attrs.foreign_parts_only === true,
            hashMatch: attrs.moviehash_match === true,
          };
        })
        .filter((result) => result.fileId > 0);
      return {
        hash,
        results: rankProviderResults(results, languages, input.preferSdh).slice(0, 50),
      };
    }),

  /** Provider download → saved alongside media (account login required). */
  subtitleDownload: hostProcedure
    .input(
      z.object({
        fileId: z.number().int().positive(),
        mediaPath: z.string().min(1).max(1024),
        language: z.string().max(16).nullable().default(null),
        overwrite: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { username, password } = await resolvedCredentials(ctx.session.user.id);
      if (!username || !password)
        throw new TRPCError({
          code: 'PRECONDITION_FAILED',
          message:
            'Subtitle download needs your OpenSubtitles account: add username + password in Video → Subtitles (or OPENSUBTITLES_USERNAME/PASSWORD on the server).',
        });
      const login = await providerFetch(ctx.session.user.id, '/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      if (!login.ok)
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Subtitle provider login failed.' });
      const { token } = (await login.json()) as { token?: string };
      const download = await providerFetch(ctx.session.user.id, '/download', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token ?? ''}` },
        body: JSON.stringify({ file_id: input.fileId }),
      });
      if (!download.ok)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: `Subtitle provider download failed (${download.status}; daily quota may be exhausted).`,
        });
      const { link, file_name: fileName } = (await download.json()) as {
        link?: string;
        file_name?: string;
      };
      if (!link || !/^https:\/\//.test(link))
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Provider returned no download link.',
        });
      const fileResponse = await fetch(link, { signal: AbortSignal.timeout(30_000) });
      if (!fileResponse.ok)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Subtitle file fetch failed.',
        });
      const bytes = new Uint8Array(await fileResponse.arrayBuffer());
      if (bytes.byteLength > MAX_SUBTITLE_BYTES)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Downloaded subtitle is too large.' });
      const decoded = decodeSubtitleBytes(bytes, null);
      const format = detectSubtitleFormat(fileName ?? 'subtitle.srt', decoded.text) ?? 'srt';
      const cues = parseSubtitleText(decoded.text, format);
      if (cues.length === 0)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Downloaded subtitle had no cues.' });
      const { abs, rel } = await guardedFile(input.mediaPath);
      const language = normalizeLanguage(input.language);
      const stem = path.basename(rel).replace(/\.[^.]+$/, '');
      const targetName = `${stem}${language ? `.${language}` : ''}.srt`;
      const targetAbs = path.join(path.dirname(abs), targetName);
      await assertWorkspacePathAllowed(targetAbs, { forbidInternalDirs: true });
      await writeFile(targetAbs, cuesToFormat(cues, 'srt'), {
        flag: input.overwrite ? 'w' : 'wx',
      }).catch((cause: NodeJS.ErrnoException) => {
        if (cause.code === 'EEXIST')
          throw new TRPCError({ code: 'CONFLICT', message: `${targetName} already exists.` });
        throw cause;
      });
      const relDir = path.posix.dirname(rel);
      return {
        path: relDir === '.' ? targetName : `${relDir}/${targetName}`,
        cues: cues.length,
        vtt: cuesToVtt(cues),
      };
    }),

  /** Provider configuration status for the caller — booleans only. */
  subtitleProviderStatus: protectedProcedure.query(async ({ ctx }) =>
    providerConfigStatus(await readUserCredentials(ctx.session.user.id), envCredentials()),
  ),

  /**
   * Save the caller's own provider credentials (user setting). A field
   * left out keeps its saved value; an empty string clears that field.
   * Secrets are stored server-side per account and never returned.
   */
  subtitleProviderSet: protectedProcedure
    .input(
      z.object({
        apiKey: z.string().max(512).optional(),
        username: z.string().max(256).optional(),
        password: z.string().max(512).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const merged = mergeProviderCredentials(
        await readUserCredentials(ctx.session.user.id),
        input,
      );
      await writeUserCredentials(ctx.session.user.id, merged);
      return providerConfigStatus(merged, envCredentials());
    }),

  /** Remove every saved provider credential for the caller. */
  subtitleProviderClear: protectedProcedure.mutation(async ({ ctx }) => {
    await rm(providerFile(ctx.session.user.id), { force: true });
    return providerConfigStatus(null, envCredentials());
  }),
};
