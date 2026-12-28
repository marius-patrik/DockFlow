import { randomUUID } from 'node:crypto';
import { mkdir, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  buildAudioTrackArgs,
  buildCaptureArgs,
  buildDiscExtractArgs,
  CAPTURE_PROFILES,
  classifyDisc,
  type DiscEntry,
  type DiscInspection,
  freedbDiscId,
  parseCueSheet,
  parseDirectoryRecords,
  parseVolumeDescriptor,
  validateCaptureDevice,
} from '../lib/video-disc';
import {
  type DvdTitlePlan,
  type DvdVmg,
  type DvdVts,
  dvdTitlePlan,
  formatDiscTime,
  type MplsPlaylist,
  mplsChapters,
  mplsPlaybackPlan,
  parseDvdVmgIfo,
  parseDvdVtsIfo,
  parseMpls,
} from '../lib/video-disc-navigation';
import { getAuth } from './auth';
import { decodeBase64WithCap } from './decode-base64-with-cap';
import { hasHostAccess } from './host-access';
import { hostProcedure, protectedProcedure } from './procedure';
import { assertWorkspacePathAllowed, resolveWorkspacePath } from './workspace-path';

/**
 * Video slice 6 (docs/plans/video-player.md §9.6): disc + capture.
 * Discs are inspected server-side (folder structures and ISO9660/Joliet
 * images parsed directly — no mounting, no root), titles extract to
 * one playable file via stream copy, audio-CD CUE images split to FLAC
 * with freedb lookup. Capture: server devices (V4L2/ALSA/x11grab,
 * AVFoundation, gdigrab/dshow) stream live HLS and remux to a file on
 * stop; browser camera/screen/mic capture uploads its recording for
 * server-side storage. CSS/AACS/BD+ are reported, never circumvented.
 * All procedures auto-project as MCP tools; host-gated throughout.
 */

const FFMPEG = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';
const FFPROBE = process.env.DOCKFLOW_FFPROBE ?? 'ffprobe';
const CAPTURE_DIR = path.join(process.cwd(), 'data', 'video-cache', 'capture');
const MAX_ENTRIES = 5000;
const MAX_CAPTURES_PER_USER = 2;
const UPLOAD_CAP_BYTES = 256 * 1024 * 1024;

async function run(
  command: string[],
  timeoutMs: number,
): Promise<{ code: number; stdout: string; stderr: string }> {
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

async function guarded(input: string): Promise<{ abs: string; rel: string }> {
  const resolved = resolveWorkspacePath(input);
  await assertWorkspacePathAllowed(resolved.abs);
  return resolved;
}

// ------------------------------------------------------------ disc walk --

async function walkFolder(abs: string, prefix = ''): Promise<DiscEntry[]> {
  const out: DiscEntry[] = [];
  const items = await readdir(abs, { withFileTypes: true }).catch(() => []);
  for (const item of items) {
    if (out.length >= MAX_ENTRIES) break;
    const rel = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.isDirectory()) out.push(...(await walkFolder(path.join(abs, item.name), rel)));
    else if (item.isFile()) {
      const info = await stat(path.join(abs, item.name)).catch(() => null);
      out.push({ path: rel, sizeBytes: info?.size ?? 0 });
    }
  }
  return out;
}

interface IsoFile extends DiscEntry {
  extent: number;
}

async function readIso(abs: string): Promise<{ label: string; files: IsoFile[] }> {
  const file = Bun.file(abs);
  if (file.size < 17 * 2048)
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Not an ISO9660 image (too small)' });
  let volume = null as ReturnType<typeof parseVolumeDescriptor>;
  for (let sector = 16; sector < 32; sector++) {
    const bytes = new Uint8Array(
      await file.slice(sector * 2048, sector * 2048 + 2048).arrayBuffer(),
    );
    if (bytes[0] === 255) break; // terminator
    const parsed = parseVolumeDescriptor(bytes);
    if (parsed?.joliet) {
      volume = parsed;
      break;
    }
    volume ??= parsed;
  }
  if (!volume)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Not an ISO9660 image (no volume descriptor)',
    });
  const files: IsoFile[] = [];
  const walk = async (
    extent: number,
    size: number,
    prefix: string,
    depth: number,
  ): Promise<void> => {
    if (depth > 8 || files.length >= MAX_ENTRIES) return;
    const data = new Uint8Array(
      await file.slice(extent * volume!.blockSize, extent * volume!.blockSize + size).arrayBuffer(),
    );
    for (const entry of parseDirectoryRecords(data, volume!.joliet)) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDir) await walk(entry.extent, entry.size, rel, depth + 1);
      else files.push({ path: rel, sizeBytes: entry.size, extent: entry.extent });
    }
  };
  await walk(volume.rootExtent, volume.rootSize, '', 0);
  return { label: volume.label, files };
}

// ------------------------------------------------- navigation (slice 22) --

const NAV_CAP_BYTES = 8 * 1024 * 1024;

interface DiscSource {
  inspection: DiscInspection & { source: 'folder' | 'iso' | 'cue' };
  entries: DiscEntry[];
  /** Read a disc-relative file (case-insensitive), capped; null absent. */
  read: (rel: string) => Promise<Uint8Array | null>;
  /** Absolute path for a disc-relative file (ISO entries extract to cache). */
  materialize: (rel: string) => Promise<string>;
}

interface PlaylistNav {
  titleId: string;
  file: string;
  playlist: MplsPlaylist;
}

interface DvdNav {
  vmg: DvdVmg;
  vtsByNumber: Map<number, DvdVts>;
  plans: Map<number, DvdTitlePlan>;
}

interface DiscNavigation {
  source: DiscSource;
  playlists: PlaylistNav[];
  dvd: DvdNav | null;
}

const upperPath = (rel: string) => rel.replace(/\\/g, '/').toUpperCase();

async function loadDiscSource(abs: string): Promise<DiscSource> {
  const info = await stat(abs).catch(() => null);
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
        const target = await materialize(rel).catch(() => null);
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

async function loadDiscNavigation(abs: string): Promise<DiscNavigation> {
  const source = await loadDiscSource(abs);
  const { inspection } = source;
  const playlists: PlaylistNav[] = [];
  let dvd: DvdNav | null = null;

  if (inspection.kind === 'bluray') {
    const entryByUpper = new Map(source.entries.map((e) => [upperPath(e.path), e]));
    let longest: { titleId: string; bytes: number } | null = null;
    for (const title of inspection.titles.filter((t) => t.kind === 'bluray-playlist')) {
      const file = title.files[0]!;
      const bytes = await source.read(file);
      const playlist = bytes ? parseMpls(bytes) : null;
      if (!playlist || playlist.playItems.length === 0) {
        title.detail = 'Playlist structure could not be parsed; play a stream instead.';
        continue;
      }
      playlists.push({ titleId: title.id, file, playlist });
      const plan = mplsPlaybackPlan(playlist, 1);
      const clipFiles = [...new Set(plan.map((s) => s.clipFile))];
      title.playable = true;
      title.files = clipFiles.map((f) => entryByUpper.get(upperPath(f))?.path ?? f);
      title.durationSec = playlist.totalDurationSec;
      title.angleCount = playlist.angleCount;
      title.chapters = mplsChapters(playlist);
      title.label = `Playlist ${path.basename(file)} · ${formatDiscTime(playlist.totalDurationSec)}`;
      title.detail =
        `${plan.length} segments in playlist order: ` +
        plan.map((s) => `${s.clip} (${formatDiscTime(s.durationSec)})`).join(' → ') +
        (playlist.angleCount > 1 ? ` · ${playlist.angleCount} angles` : '') +
        (playlist.subPaths.length > 0 ? ` · ${playlist.subPaths.length} subpath(s)` : '');
      const bytesTotal = title.files.reduce(
        (sum, f) => sum + (entryByUpper.get(upperPath(f))?.sizeBytes ?? 0),
        0,
      );
      title.sizeBytes = bytesTotal;
      if (!longest || bytesTotal > longest.bytes)
        longest = { titleId: title.id, bytes: bytesTotal };
    }
    if (longest) {
      const largestStream = Math.max(
        0,
        ...inspection.titles.filter((t) => t.kind === 'bluray-stream').map((t) => t.sizeBytes),
      );
      if (longest.bytes >= largestStream) {
        for (const title of inspection.titles) title.mainFeature = title.id === longest.titleId;
      }
    }
    if (playlists.length > 0)
      inspection.menus = {
        ...inspection.menus,
        status: `${inspection.menus.status} ${playlists.length} playlist(s) parsed: playback order, chapters and angles are available and playlists play directly.`,
      };
  }

  if (inspection.kind === 'dvd') {
    const vmgBytes = await source.read('VIDEO_TS/VIDEO_TS.IFO');
    const vmg = vmgBytes ? parseDvdVmgIfo(vmgBytes) : null;
    if (vmg && vmg.titles.length > 0) {
      const vtsByNumber = new Map<number, DvdVts>();
      for (const vtsNumber of new Set(vmg.titles.map((t) => t.vtsNumber))) {
        const padded = String(vtsNumber).padStart(2, '0');
        const bytes = await source.read(`VIDEO_TS/VTS_${padded}_0.IFO`);
        const vts = bytes ? parseDvdVtsIfo(bytes) : null;
        if (vts) vtsByNumber.set(vtsNumber, vts);
      }
      const plans = new Map<number, DvdTitlePlan>();
      const entryByUpper = new Map(source.entries.map((e) => [upperPath(e.path), e]));
      const titles = vmg.titles.map((entry) => {
        const plan = dvdTitlePlan(vmg, vtsByNumber, entry.titleNumber, 1);
        if (plan) plans.set(entry.titleNumber, plan);
        const padded = String(entry.vtsNumber).padStart(2, '0');
        const files = source.entries
          .filter((e) => new RegExp(`^VIDEO_TS/VTS_${padded}_[1-9]\\.VOB$`, 'i').test(e.path))
          .sort((a, b) => a.path.localeCompare(b.path))
          .map((e) => e.path);
        const vts = vtsByNumber.get(entry.vtsNumber);
        const detail = vts
          ? [
              `${vts.video.standard} ${vts.video.aspect}`,
              ...vts.audioStreams.map((s) => s.label),
              ...vts.subpictureStreams.map((s) => `subs ${s.label}`),
            ].join(' · ')
          : undefined;
        return {
          id: `title-${entry.titleNumber}`,
          kind: 'dvd-title' as const,
          label: plan
            ? `Title ${entry.titleNumber} · ${formatDiscTime(plan.durationSec)}`
            : `Title ${entry.titleNumber}`,
          files,
          sizeBytes: files.reduce(
            (sum, f) => sum + (entryByUpper.get(upperPath(f))?.sizeBytes ?? 0),
            0,
          ),
          mainFeature: false,
          playable: files.length > 0,
          durationSec: plan?.durationSec,
          angleCount: plan?.angleCount ?? entry.angleCount,
          chapters: plan?.chapters,
          detail,
        };
      });
      const longest = titles.reduce<(typeof titles)[number] | null>(
        (best, t) => (!best || (t.durationSec ?? 0) > (best.durationSec ?? 0) ? t : best),
        null,
      );
      if (longest) longest.mainFeature = true;
      inspection.titles = titles;
      inspection.region =
        vmg.allowedRegions.length === 8
          ? 'Region-free disc (IFO region mask 0x00). Dockflow does not enforce region coding on unencrypted titles.'
          : `IFO region mask allows region(s) ${vmg.allowedRegions.join(', ')} only. Dockflow reports this and does not enforce region coding on unencrypted titles.`;
      inspection.menus = {
        ...inspection.menus,
        status:
          'DVD menus (IFO navigation programs) are listed, not executed; titles, chapters, angles, audio/subtitle streams and region are read from the IFO tables and titles play directly.',
      };
      dvd = { vmg, vtsByNumber, plans };
    }
  }

  return { source, playlists, dvd };
}

export async function inspectDisc(
  abs: string,
): Promise<DiscInspection & { source: 'folder' | 'iso' | 'cue' }> {
  const { source } = await loadDiscNavigation(abs);
  return source.inspection;
}

/** Full parsed navigation model for agents (no extraction). */
export async function discNavigationModel(abs: string) {
  const { source, playlists, dvd } = await loadDiscNavigation(abs);
  const { inspection } = source;
  return {
    kind: inspection.kind,
    label: inspection.label,
    source: inspection.source,
    region: inspection.region,
    menus: inspection.menus,
    encryption: inspection.encryption,
    titles: inspection.titles,
    playlists: playlists.map(({ titleId, file, playlist }) => ({
      titleId,
      file,
      version: playlist.version,
      playbackType: playlist.playbackType,
      totalDurationSec: playlist.totalDurationSec,
      angleCount: playlist.angleCount,
      segments: mplsPlaybackPlan(playlist, 1),
      playItems: playlist.playItems,
      subPaths: playlist.subPaths,
      marks: playlist.marks,
      chapters: mplsChapters(playlist),
    })),
    dvd: dvd
      ? {
          regionMask: dvd.vmg.regionMask,
          allowedRegions: dvd.vmg.allowedRegions,
          titleSetCount: dvd.vmg.titleSetCount,
          titles: dvd.vmg.titles.map((entry) => {
            const plan = dvd.plans.get(entry.titleNumber);
            const vts = dvd.vtsByNumber.get(entry.vtsNumber);
            return {
              ...entry,
              durationSec: plan?.durationSec ?? null,
              angleCount: plan?.angleCount ?? entry.angleCount,
              chapters: plan?.chapters ?? [],
              cells: plan?.cells ?? [],
              video: vts?.video ?? null,
              audioStreams: vts?.audioStreams ?? [],
              subpictureStreams: vts?.subpictureStreams ?? [],
            };
          }),
        }
      : null,
  };
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'disc';

async function runFfmpegOrThrow(args: string[], what: string): Promise<void> {
  const result = await run(args, 30 * 60_000);
  if (result.code !== 0)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `${what} failed (encrypted or damaged disc?): ${result.stderr.slice(0, 300)}`,
    });
}

/** Blu-ray playlist extraction: trim each segment (stream copy) in
 * authored order for the chosen angle, then concatenate. */
async function extractPlaylist(
  nav: DiscNavigation,
  playlistNav: PlaylistNav,
  angle: number,
  outAbs: string,
): Promise<void> {
  const plan = mplsPlaybackPlan(playlistNav.playlist, angle);
  const workDir = path.join(
    CAPTURE_DIR,
    'playlist-extract',
    `${slug(nav.source.inspection.label)}-${playlistNav.titleId}-a${angle}`,
  );
  await mkdir(workDir, { recursive: true });
  const segmentFiles: string[] = [];
  for (const [i, segment] of plan.entries()) {
    const clipAbs = await nav.source.materialize(segment.clipFile);
    const segmentOut = path.join(workDir, `seg-${String(i).padStart(3, '0')}.mkv`);
    if (!(await Bun.file(segmentOut).exists())) {
      await runFfmpegOrThrow(
        [
          FFMPEG,
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-i',
          clipAbs,
          '-ss',
          segment.inSec.toFixed(3),
          '-to',
          segment.outSec.toFixed(3),
          '-map',
          '0',
          '-c',
          'copy',
          '-avoid_negative_ts',
          'make_zero',
          segmentOut,
        ],
        `Playlist segment ${i + 1} extraction`,
      );
    }
    segmentFiles.push(segmentOut);
  }
  if (segmentFiles.length === 1) {
    await runFfmpegOrThrow(
      [
        FFMPEG,
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        segmentFiles[0]!,
        '-map',
        '0',
        '-c',
        'copy',
        outAbs,
      ],
      'Playlist extraction',
    );
    return;
  }
  const listPath = path.join(workDir, 'concat.txt');
  await Bun.write(
    listPath,
    segmentFiles.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n'),
  );
  await runFfmpegOrThrow(
    [
      FFMPEG,
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      listPath,
      '-map',
      '0',
      '-c',
      'copy',
      outAbs,
    ],
    'Playlist concatenation',
  );
}

/** DVD title extraction for a chosen angle: assemble the selected
 * cells' sector ranges from the title VOB set in playback order,
 * then stream-copy to MKV. */
async function extractDvdTitle(
  nav: DiscNavigation,
  titleFiles: string[],
  plan: DvdTitlePlan,
  outAbs: string,
): Promise<void> {
  const absFiles: string[] = [];
  for (const rel of titleFiles) absFiles.push(await nav.source.materialize(rel));
  const sizes: number[] = [];
  for (const file of absFiles) sizes.push(Bun.file(file).size);
  const workDir = path.join(CAPTURE_DIR, 'dvd-extract');
  await mkdir(workDir, { recursive: true });
  const tmpVob = path.join(
    workDir,
    `${slug(nav.source.inspection.label)}-title-${plan.titleNumber}.vob`,
  );
  const writer = Bun.file(tmpVob).writer();
  try {
    for (const cell of plan.cells) {
      let byteStart = cell.firstSector * 2048;
      let remaining = (cell.lastSector - cell.firstSector + 1) * 2048;
      let fileIndex = 0;
      while (fileIndex < absFiles.length && byteStart >= sizes[fileIndex]!) {
        byteStart -= sizes[fileIndex]!;
        fileIndex++;
      }
      while (remaining > 0 && fileIndex < absFiles.length) {
        const available = sizes[fileIndex]! - byteStart;
        const take = Math.min(remaining, available);
        let offset = byteStart;
        let left = take;
        while (left > 0) {
          const chunk = Math.min(left, 8 * 1024 * 1024);
          await writer.write(
            await Bun.file(absFiles[fileIndex]!)
              .slice(offset, offset + chunk)
              .arrayBuffer(),
          );
          offset += chunk;
          left -= chunk;
        }
        remaining -= take;
        fileIndex++;
        byteStart = 0;
      }
    }
  } finally {
    await writer.end();
  }
  await runFfmpegOrThrow(buildDiscExtractArgs(FFMPEG, [tmpVob], outAbs), 'DVD title extraction');
}

export async function extractDiscTitle(
  abs: string,
  titleId: string,
  angle = 1,
): Promise<{ outputPath: string; title: string; angle: number }> {
  const nav = await loadDiscNavigation(abs);
  const { inspection } = nav.source;
  const title = inspection.titles.find((t) => t.id === titleId);
  if (!title) throw new TRPCError({ code: 'NOT_FOUND', message: `Unknown title ${titleId}` });
  if (!title.playable)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `${title.label} is structure only; play a stream/title instead`,
    });
  const usedAngle = Math.min(Math.max(1, Math.floor(angle) || 1), title.angleCount ?? 1);
  const playlistNav = nav.playlists.find((p) => p.titleId === titleId);
  const dvdPlan =
    inspection.kind === 'dvd' && nav.dvd
      ? dvdTitlePlan(
          nav.dvd.vmg,
          nav.dvd.vtsByNumber,
          Number(titleId.replace('title-', '')),
          usedAngle,
        )
      : null;
  const navigationExtraction = Boolean(playlistNav || (dvdPlan && dvdPlan.cells.length > 0));
  const outRel = `video-output/disc/${slug(inspection.label)}-${title.id}${navigationExtraction ? `-angle${usedAngle}` : ''}.${title.kind === 'audio-track' ? 'flac' : 'mkv'}`;
  const out = resolveWorkspacePath(outRel);
  await mkdir(path.dirname(out.abs), { recursive: true });
  if (await Bun.file(out.abs).exists())
    return { outputPath: outRel, title: title.label, angle: usedAngle };

  if (playlistNav) {
    await extractPlaylist(nav, playlistNav, usedAngle, out.abs);
    return { outputPath: outRel, title: title.label, angle: usedAngle };
  }
  if (dvdPlan && dvdPlan.cells.length > 0) {
    await extractDvdTitle(nav, title.files, dvdPlan, out.abs);
    return { outputPath: outRel, title: title.label, angle: usedAngle };
  }

  let args: string[];
  if (inspection.source === 'cue') {
    const sheet = parseCueSheet(await Bun.file(abs).text());
    const index = sheet.tracks.findIndex((t) => `track-${t.number}` === titleId);
    const track = sheet.tracks[index]!;
    const audioAbs = path.resolve(path.dirname(abs), sheet.file ?? '');
    if (!audioAbs.startsWith(path.dirname(abs) + path.sep))
      throw new TRPCError({ code: 'FORBIDDEN', message: 'CUE audio file escapes the disc folder' });
    let total: number | null = null;
    const probe = await run(
      [FFPROBE, '-v', 'quiet', '-show_entries', 'format=duration', '-of', 'csv=p=0', audioAbs],
      30_000,
    );
    if (probe.code === 0) total = Number(probe.stdout.trim()) || null;
    args = buildAudioTrackArgs(
      FFMPEG,
      audioAbs,
      track.startSec,
      sheet.tracks[index + 1]?.startSec ?? total,
      out.abs,
    );
  } else {
    const absFiles: string[] = [];
    for (const rel of title.files) absFiles.push(await nav.source.materialize(rel));
    args = buildDiscExtractArgs(FFMPEG, absFiles, out.abs);
  }
  await runFfmpegOrThrow(args, 'Title extraction');
  return { outputPath: outRel, title: title.label, angle: usedAngle };
}

// --------------------------------------------------------------- capture --

interface CaptureSession {
  id: string;
  userId: string;
  kind: string;
  device: string;
  startedAt: number;
  proc: ReturnType<typeof Bun.spawn> | null;
  state: 'live' | 'stopped' | 'error';
  error: string | null;
}
const captures = new Map<string, CaptureSession>();

const publicCapture = (c: CaptureSession) => ({
  id: c.id,
  kind: c.kind,
  device: c.device,
  startedAt: c.startedAt,
  state: c.state,
  error: c.error,
  playlistUrl: `/api/video/capture/${c.id}/index.m3u8`,
});

export async function startCapture(
  userId: string,
  input: {
    kind: 'camera' | 'screen' | 'microphone';
    device: string;
    audioDevice?: string | undefined;
    profileId: string;
    durationSec: number | null;
  },
): Promise<ReturnType<typeof publicCapture>> {
  const platform = process.platform as 'linux' | 'darwin' | 'win32';
  const problem = validateCaptureDevice(input.kind, platform, input.device);
  if (problem)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Invalid capture device: expected ${problem}`,
    });
  if (
    [...captures.values()].filter((c) => c.userId === userId && c.state === 'live').length >=
    MAX_CAPTURES_PER_USER
  )
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Capture session limit reached' });
  const profile = CAPTURE_PROFILES.find((p) => p.id === input.profileId) ?? CAPTURE_PROFILES[0]!;
  const id = randomUUID();
  const dir = path.join(CAPTURE_DIR, id);
  await mkdir(dir, { recursive: true });
  const args = buildCaptureArgs(FFMPEG, {
    kind: input.kind,
    platform,
    device: input.device,
    audioDevice: input.audioDevice,
    profile,
    durationSec: input.durationSec,
    playlistPath: path.join(dir, 'index.m3u8'),
  });
  const proc = Bun.spawn(args, { stdout: 'ignore', stderr: 'pipe' });
  const session: CaptureSession = {
    id,
    userId,
    kind: input.kind,
    device: input.device,
    startedAt: Date.now(),
    proc,
    state: 'live',
    error: null,
  };
  captures.set(id, session);
  void (async () => {
    const stderr = await new Response(proc.stderr).text();
    const code = await proc.exited;
    if (session.state === 'live') {
      session.state = code === 0 ? 'stopped' : 'error';
      if (code !== 0) session.error = stderr.slice(-400) || `ffmpeg exited ${code}`;
    }
  })();
  // Fail fast on a missing device: wait for the first segment or an
  // ffmpeg exit, whichever comes first (bounded; load varies).
  for (let i = 0; i < 50 && session.state === 'live'; i++) {
    if (await Bun.file(path.join(dir, 'index.m3u8')).exists()) break;
    await Bun.sleep(100);
  }
  if (session.state === 'error')
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Capture failed to start: ${session.error}`,
    });
  return publicCapture(session);
}

export async function stopCapture(
  userId: string,
  id: string,
): Promise<{ outputPath: string | null; state: string }> {
  const session = captures.get(id);
  if (!session || session.userId !== userId)
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown capture session' });
  if (session.state === 'live') {
    session.state = 'stopped';
    session.proc?.kill('SIGINT');
    await Promise.race([session.proc?.exited, Bun.sleep(5000)]);
    session.proc?.kill();
  }
  const playlist = path.join(CAPTURE_DIR, id, 'index.m3u8');
  if (!(await Bun.file(playlist).exists())) return { outputPath: null, state: session.state };
  const outRel = `video-output/captures/capture-${id.slice(0, 8)}.${session.kind === 'microphone' ? 'm4a' : 'mp4'}`;
  const out = resolveWorkspacePath(outRel);
  await mkdir(path.dirname(out.abs), { recursive: true });
  const result = await run(
    [FFMPEG, '-hide_banner', '-loglevel', 'error', '-y', '-i', playlist, '-c', 'copy', out.abs],
    10 * 60_000,
  );
  return { outputPath: result.code === 0 ? outRel : null, state: session.state };
}

export async function handleCaptureRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/video/capture/')) return null;
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: 'unauthorized' }, { status: 401 });
  if (!(await hasHostAccess(session.user.id)))
    return Response.json({ error: 'host access required' }, { status: 403 });
  const parts = url.pathname.split('/').filter(Boolean);
  const capture = parts[3] ? captures.get(parts[3]) : undefined;
  if (!capture || capture.userId !== session.user.id)
    return Response.json({ error: 'unknown capture' }, { status: 404 });
  const name = parts[4] ?? 'index.m3u8';
  if (!/^(index\.m3u8|seg\d{5}\.ts)$/.test(name))
    return Response.json({ error: 'bad segment name' }, { status: 400 });
  const file = Bun.file(path.join(CAPTURE_DIR, capture.id, name));
  if (!(await file.exists())) return Response.json({ error: 'segment not ready' }, { status: 404 });
  return new Response(file, {
    headers: {
      'content-type': name.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t',
      'cache-control': name.endsWith('.m3u8') ? 'no-cache' : 'private, max-age=60',
    },
  });
}

// ------------------------------------------------------------ procedures --

const discPathInput = z.object({ path: z.string().min(1).max(1024) });

export const videoDiscProcedures = {
  discInspect: hostProcedure.input(discPathInput).mutation(async ({ input }) => {
    const { abs } = await guarded(input.path);
    return inspectDisc(abs);
  }),

  /** Full parsed navigation model (MPLS playlists / DVD IFO titles,
   * chapters, angles, streams, region) without extracting. */
  discNavigation: hostProcedure.input(discPathInput).mutation(async ({ input }) => {
    const { abs } = await guarded(input.path);
    return discNavigationModel(abs);
  }),

  /** Extract a title/track to one playable file, then open it normally.
   * Angle is 1-based for multi-angle playlists/DVD titles. */
  discExtractTitle: hostProcedure
    .input(
      discPathInput.extend({
        titleId: z.string().min(1).max(128),
        angle: z.number().int().min(1).max(9).default(1),
      }),
    )
    .mutation(async ({ input }) => {
      const { abs } = await guarded(input.path);
      return extractDiscTitle(abs, input.titleId, input.angle);
    }),

  /** freedb/CDDB lookup for a CUE image (disc id from track offsets). */
  audioCdLookup: hostProcedure.input(discPathInput).mutation(async ({ input }) => {
    const { abs } = await guarded(input.path);
    if (!/\.cue$/i.test(abs))
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Lookup needs a .cue sheet' });
    const sheet = parseCueSheet(await Bun.file(abs).text());
    const audioAbs = path.resolve(path.dirname(abs), sheet.file ?? '');
    if (!audioAbs.startsWith(path.dirname(abs) + path.sep))
      throw new TRPCError({ code: 'FORBIDDEN', message: 'CUE audio file escapes the disc folder' });
    const probe = await run(
      [FFPROBE, '-v', 'quiet', '-show_entries', 'format=duration', '-of', 'csv=p=0', audioAbs],
      30_000,
    );
    const totalSec = Number(probe.stdout.trim()) || 0;
    const starts = sheet.tracks.map((t) => t.startSec);
    const discId = freedbDiscId(starts, totalSec);
    const offsets = starts.map((s) => Math.round((s + 2) * 75)).join('+');
    const query = `cddb+query+${discId}+${starts.length}+${offsets}+${Math.round(totalSec + 2)}`;
    try {
      const response = await fetch(
        `https://gnudb.gnudb.org/~cddb/cddb.cgi?cmd=${query}&hello=dockflow+localhost+dockflow+1.0&proto=6`,
        { signal: AbortSignal.timeout(8000) },
      );
      const text = (await response.text()).slice(0, 4000);
      const first = text.split('\n')[0] ?? '';
      const matches = text
        .split('\n')
        .filter((line) => /^(200|210|211)\s/.test(line) || /^[a-z]+\s+[0-9a-f]{8}\s/.test(line))
        .map((line) => line.replace(/^\d+\s+/, '').trim())
        .filter(Boolean)
        .slice(0, 10);
      return { discId, status: first, matches, sheet };
    } catch (error) {
      return {
        discId,
        status: `freedb unreachable: ${error instanceof Error ? error.message : String(error)}`,
        matches: [] as string[],
        sheet,
      };
    }
  }),

  /** Physical drives + eject status (host/Tauri surface). */
  discDrives: hostProcedure.query(async () => {
    const drives: Array<{ device: string; present: boolean }> = [];
    if (process.platform === 'linux') {
      const dev = await readdir('/dev').catch(() => [] as string[]);
      for (const name of dev.filter((n) => /^sr\d+$/.test(n) || n === 'cdrom').sort())
        drives.push({ device: `/dev/${name}`, present: true });
    }
    return {
      platform: process.platform,
      drives,
      status:
        drives.length > 0
          ? 'Optical drive(s) visible to the server; disc folders/ISO images open through discInspect.'
          : 'No optical drive visible to the server (VM/host has none attached). Disc folders, ISO images and CUE sheets open through discInspect; physical-drive playback is a Tauri/host feature.',
    };
  }),

  discEject: hostProcedure
    .input(z.object({ device: z.string().max(32) }))
    .mutation(async ({ input }) => {
      if (!/^\/dev\/(sr\d+|cdrom)$/.test(input.device))
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Device must be /dev/srN or /dev/cdrom',
        });
      const result = await run(['eject', input.device], 30_000).catch(() => null);
      if (!result)
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'eject command not available on this host',
        });
      if (result.code !== 0)
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `Eject failed: ${result.stderr.slice(0, 200)}`,
        });
      return { ejected: input.device };
    }),

  captureDevices: hostProcedure.query(async () => {
    const platform = process.platform;
    const cameras: string[] = [];
    const audio: string[] = [];
    if (platform === 'linux') {
      const dev = await readdir('/dev').catch(() => [] as string[]);
      cameras.push(
        ...dev
          .filter((n) => /^video\d+$/.test(n))
          .sort()
          .map((n) => `/dev/${n}`),
      );
      const snd = await readdir('/dev/snd').catch(() => [] as string[]);
      audio.push(
        ...snd
          .filter((n) => /^pcmC\d+D\d+c$/.test(n))
          .sort()
          .map((n) => `hw:${n.slice(4, 5)}`),
      );
      if (audio.length) audio.unshift('default');
    }
    return {
      platform,
      cameras,
      audioDevices: audio,
      profiles: CAPTURE_PROFILES,
      status:
        platform === 'linux' && cameras.length === 0
          ? 'No V4L2 camera on the server (VM). Browser camera/screen/microphone capture works from the panel; server capture activates on a host with devices (x11grab screen needs an X display).'
          : 'Server capture devices listed; browser camera/screen/microphone capture also works from the panel.',
    };
  }),

  captureStart: hostProcedure
    .input(
      z.object({
        kind: z.enum(['camera', 'screen', 'microphone']),
        device: z.string().max(96).default(''),
        audioDevice: z.string().max(96).optional(),
        profileId: z.string().max(32).default('720p30'),
        durationSec: z
          .number()
          .int()
          .min(1)
          .max(4 * 3600)
          .nullable()
          .default(null),
      }),
    )
    .mutation(({ ctx, input }) => startCapture(ctx.session.user.id, input)),

  captureStop: hostProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(({ ctx, input }) => stopCapture(ctx.session.user.id, input.id)),

  captureSessions: protectedProcedure.query(({ ctx }) =>
    [...captures.values()].filter((c) => c.userId === ctx.session.user.id).map(publicCapture),
  ),

  /** Browser capture (camera/screen/mic via getUserMedia in the panel)
   * uploads its recording; the server stores it as a library-playable
   * file. Input capture is client device access, processing/storage
   * stays server-side. */
  captureUpload: hostProcedure
    .input(
      z.object({
        kind: z.enum(['camera', 'screen', 'microphone']),
        mimeType: z.string().max(128),
        dataBase64: z.string().min(1),
      }),
    )
    .mutation(async ({ input }) => {
      const ext = /mp4/.test(input.mimeType) ? 'mp4' : /ogg/.test(input.mimeType) ? 'ogg' : 'webm';
      const buffer = decodeBase64WithCap(input.dataBase64, UPLOAD_CAP_BYTES);
      const outRel = `video-output/captures/${input.kind}-${new Date().toISOString().replace(/[:.]/g, '-')}.${ext}`;
      const out = resolveWorkspacePath(outRel);
      await mkdir(path.dirname(out.abs), { recursive: true });
      await Bun.write(out.abs, buffer);
      return { outputPath: outRel, sizeBytes: buffer.length };
    }),
};
