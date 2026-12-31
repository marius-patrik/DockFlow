import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { classifyDisc } from '@dockflow/client/lib/classify-disc';
import { parseCueSheet } from '@dockflow/client/lib/video-disc-parse-cue-sheet';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { CAPTURE_DIR, type DiscSource, NAV_CAP_BYTES } from './disc-source-types';
import { readIso } from './read-iso';
import { slug } from './slug';
import { upperPath } from './upper-path';
import { walkFolder } from './walk-folder';

export async function loadDiscSource(abs: string): Promise<DiscSource> {
  const info = await stat(abs).catch((error: unknown) => {
    ignoreCaughtError(
      'load disc source in video disc',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  });
  if (!info) throw new TRPCError({ code: 'NOT_FOUND', message: 'Disc path not found' });
  if (info.isDirectory()) {
    const entries = await walkFolder(abs);
    const byUpper = new Map(entries.map((e) => [upperPath(e.path), e]));
    const materialize = async (rel: string): Promise<string> => {
      const entry = byUpper.get(upperPath(rel));
      if (!entry) throw new TRPCError({ code: 'NOT_FOUND', message: `Missing on disc: ${rel}` });
      const target = path.join(abs, entry.path);
      const { realpath } = await import('node:fs/promises');
      const rootReal = await realpath(abs);
      const real = await realpath(target);
      if (real !== rootReal && !real.startsWith(rootReal + path.sep))
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Disc file escapes the disc root' });
      return target;
    };
    return {
      inspection: { ...classifyDisc(entries, path.basename(abs)), source: 'folder' },
      entries,
      read: async (rel) => {
        const entry = byUpper.get(upperPath(rel));
        if (!entry || entry.sizeBytes > NAV_CAP_BYTES) return null;
        const target = await materialize(rel).catch((error: unknown) => {
          ignoreCaughtError(
            'materialize in video disc',
            error,
            'absent or unreadable path is the expected probe outcome',
          );
          return null;
        });
        if (!target) return null;
        return new Uint8Array(await Bun.file(target).arrayBuffer());
      },
      materialize,
    };
  }
  if (/\.iso$/i.test(abs)) {
    const iso = await readIso(abs);
    const byUpper = new Map(iso.files.map((f) => [upperPath(f.path), f]));
    const label = iso.label || path.basename(abs);
    const materialize = async (rel: string): Promise<string> => {
      const entry = byUpper.get(upperPath(rel));
      if (!entry) throw new TRPCError({ code: 'NOT_FOUND', message: `Missing in ISO: ${rel}` });
      const cacheDir = path.join(CAPTURE_DIR, 'iso-extract', slug(label));
      const dest = path.join(cacheDir, ...entry.path.split('/'));
      await mkdir(path.dirname(dest), { recursive: true });
      if (!(await Bun.file(dest).exists())) {
        await Bun.write(
          dest,
          Bun.file(abs).slice(entry.extent * 2048, entry.extent * 2048 + entry.sizeBytes),
        );
      }
      return dest;
    };
    return {
      inspection: { ...classifyDisc(iso.files, label), source: 'iso' },
      entries: iso.files,
      read: async (rel) => {
        const entry = byUpper.get(upperPath(rel));
        if (!entry || entry.sizeBytes > NAV_CAP_BYTES) return null;
        return new Uint8Array(
          await Bun.file(abs)
            .slice(entry.extent * 2048, entry.extent * 2048 + entry.sizeBytes)
            .arrayBuffer(),
        );
      },
      materialize,
    };
  }
  if (/\.cue$/i.test(abs)) {
    const sheet = parseCueSheet(await Bun.file(abs).text());
    const titles = sheet.tracks.map((track, i) => ({
      id: `track-${track.number}`,
      kind: 'audio-track' as const,
      label: track.title ?? `Track ${track.number}`,
      files: sheet.file ? [sheet.file] : [],
      sizeBytes: 0,
      mainFeature: i === 0,
      playable: sheet.file !== null,
    }));
    return {
      inspection: {
        kind: 'audiocd',
        label: sheet.title ?? path.basename(abs),
        titles,
        entryCount: sheet.tracks.length,
        totalBytes: info.size,
        menus: {
          present: false,
          status: 'Audio CD image (CUE): tracks extract to FLAC; freedb lookup available.',
        },
        encryption: { status: 'none-detected', detail: 'Audio CD images carry no encryption.' },
        region: 'No region coding for audio CD.',
        source: 'cue',
      },
      entries: [],
      read: async () => null,
      materialize: async (rel) => {
        throw new TRPCError({ code: 'NOT_FOUND', message: `Missing on disc: ${rel}` });
      },
    };
  }
  throw new TRPCError({
    code: 'BAD_REQUEST',
    message: 'Disc source must be a disc folder (VIDEO_TS/BDMV/…), an .iso image, or a .cue sheet',
  });
}
