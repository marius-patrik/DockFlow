import { mkdir, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import {
  buildDiscExtractArgs,
  classifyDisc,
  type DiscEntry,
  type DiscInspection,
  parseCueSheet,
  parseDirectoryRecords,
  parseVolumeDescriptor,
} from '@dockflow/client/lib/video-disc';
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
} from '@dockflow/client/lib/video-disc-navigation';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { assertWorkspacePathAllowed, resolveWorkspacePath } from '../workspace-path';

export const FFMPEG = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';
export const FFPROBE = process.env.DOCKFLOW_FFPROBE ?? 'ffprobe';
export const CAPTURE_DIR = path.join(process.cwd(), 'data', 'video-cache', 'capture');
export const MAX_ENTRIES = 5000;
export const MAX_CAPTURES_PER_USER = 2;
export const UPLOAD_CAP_BYTES = 256 * 1024 * 1024;

export async function run(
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

export async function guarded(input: string): Promise<{ abs: string; rel: string }> {
  const resolved = resolveWorkspacePath(input);
  await assertWorkspacePathAllowed(resolved.abs);
  return resolved;
}

// ------------------------------------------------------------ disc walk --

export async function walkFolder(abs: string, prefix = ''): Promise<DiscEntry[]> {
  const out: DiscEntry[] = [];
  const items = await readdir(abs, { withFileTypes: true }).catch((error: unknown) => {
    ignoreCaughtError(
      'walk folder in video disc',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return [];
  });
  for (const item of items) {
    if (out.length >= MAX_ENTRIES) break;
    const rel = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.isDirectory()) out.push(...(await walkFolder(path.join(abs, item.name), rel)));
    else if (item.isFile()) {
      const info = await stat(path.join(abs, item.name)).catch((error: unknown) => {
        ignoreCaughtError(
          'items in video disc',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return null;
      });
      out.push({ path: rel, sizeBytes: info?.size ?? 0 });
    }
  }
  return out;
}

export interface IsoFile extends DiscEntry {
  extent: number;
}

export async function readIso(abs: string): Promise<{ label: string; files: IsoFile[] }> {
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

export const NAV_CAP_BYTES = 8 * 1024 * 1024;

export interface DiscSource {
  inspection: DiscInspection & { source: 'folder' | 'iso' | 'cue' };
  entries: DiscEntry[];
  /** Read a disc-relative file (case-insensitive), capped; null absent. */
  read: (rel: string) => Promise<Uint8Array | null>;
  /** Absolute path for a disc-relative file (ISO entries extract to cache). */
  materialize: (rel: string) => Promise<string>;
}

export interface PlaylistNav {
  titleId: string;
  file: string;
  playlist: MplsPlaylist;
}

export interface DvdNav {
  vmg: DvdVmg;
  vtsByNumber: Map<number, DvdVts>;
  plans: Map<number, DvdTitlePlan>;
}

export interface DiscNavigation {
  source: DiscSource;
  playlists: PlaylistNav[];
  dvd: DvdNav | null;
}

export const upperPath = (rel: string) => rel.replace(/\\/g, '/').toUpperCase();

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

export async function loadDiscNavigation(abs: string): Promise<DiscNavigation> {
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

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'disc';

export async function runFfmpegOrThrow(args: string[], what: string): Promise<void> {
  const result = await run(args, 30 * 60_000);
  if (result.code !== 0)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `${what} failed (encrypted or damaged disc?): ${result.stderr.slice(0, 300)}`,
    });
}

/** Blu-ray playlist extraction: trim each segment (stream copy) in
 * authored order for the chosen angle, then concatenate. */
export async function extractPlaylist(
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
export async function extractDvdTitle(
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
