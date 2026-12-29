/**
 * Video slice 6 pure logic (.agents/notes/plans/video-player.md §9.6): disc
 * structure classification (DVD-Video / Blu-ray / VCD / SVCD / audio CD),
 * ISO9660 (+Joliet) directory parsing, CUE sheet + freedb disc-id,
 * disc-title extraction argv, and capture-device argv builders.
 * No I/O here — the server (packages/server/src/video-disc.ts) walks folders /
 * ISO images, runs ffmpeg, and owns capture sessions; the client
 * capture surface is getUserMedia/getDisplayMedia input only.
 *
 * Legal status (§10): unencrypted structures play; CSS/AACS/BD+ are
 * never circumvented — classification reports them plainly.
 */

export interface DiscEntry {
  /** POSIX path relative to disc root, e.g. VIDEO_TS/VTS_01_1.VOB */
  path: string;
  sizeBytes: number;
}

export type DiscKind = 'dvd' | 'bluray' | 'vcd' | 'svcd' | 'audiocd' | 'data' | 'unknown';

export interface DiscTitle {
  id: string;
  kind: 'dvd-title' | 'bluray-stream' | 'bluray-playlist' | 'vcd-track' | 'audio-track';
  label: string;
  /** Disc-relative files that make up the title, in playback order. */
  files: string[];
  sizeBytes: number;
  mainFeature: boolean;
  /** False for structure-only entries (unparseable playlist, .cda). */
  playable: boolean;
  /** Slice 22 navigation enrichment (MPLS / DVD IFO), when parsed. */
  durationSec?: number | undefined;
  angleCount?: number | undefined;
  chapters?: Array<{ index: number; startSec: number; label: string }> | undefined;
  /** Stream/segment readout (audio/subpicture labels, segment order). */
  detail?: string | undefined;
}

export interface DiscInspection {
  kind: DiscKind;
  label: string;
  titles: DiscTitle[];
  entryCount: number;
  totalBytes: number;
  menus: { present: boolean; status: string };
  encryption: { status: 'none-detected' | 'aacs' | 'bd-plus' | 'css-unknown'; detail: string };
  region: string;
}

const upper = (p: string) => p.replace(/\\/g, '/').replace(/^\.\//, '').toUpperCase();
const base = (p: string) => upper(p).split('/').pop() ?? '';

export function classifyDisc(entries: DiscEntry[], label = ''): DiscInspection {
  const norm = entries.map((e) => ({ ...e, up: upper(e.path) }));
  const has = (prefix: string) =>
    norm.some((e) => e.up === prefix || e.up.startsWith(`${prefix}/`));
  const totalBytes = entries.reduce((s, e) => s + e.sizeBytes, 0);
  const titles: DiscTitle[] = [];
  let kind: DiscKind = 'unknown';
  let menus = { present: false, status: 'No disc menus in this structure.' };
  let encryption: DiscInspection['encryption'] = {
    status: 'none-detected',
    detail: 'No AACS/BD+ structure detected; unencrypted content plays directly.',
  };

  if (has('BDMV')) {
    kind = 'bluray';
    const streams = norm
      .filter((e) => /^BDMV\/STREAM\/\d+\.M2TS$/.test(e.up))
      .sort((a, b) => a.up.localeCompare(b.up));
    const largest = streams.reduce((m, e) => Math.max(m, e.sizeBytes), 0);
    for (const s of streams) {
      titles.push({
        id: `stream-${base(s.path).replace(/\.M2TS$/, '')}`,
        kind: 'bluray-stream',
        label: `Stream ${base(s.path)}`,
        files: [s.path],
        sizeBytes: s.sizeBytes,
        mainFeature: s.sizeBytes === largest && largest > 0,
        playable: true,
      });
    }
    for (const p of norm.filter((e) => /^BDMV\/PLAYLIST\/\d+\.MPLS$/.test(e.up))) {
      titles.push({
        id: `playlist-${base(p.path).replace(/\.MPLS$/, '')}`,
        kind: 'bluray-playlist',
        label: `Playlist ${base(p.path)}`,
        files: [p.path],
        sizeBytes: p.sizeBytes,
        mainFeature: false,
        playable: false,
      });
    }
    menus = {
      present: has('BDMV/JAR') || norm.some((e) => e.up.endsWith('.BDJO')),
      status:
        'Blu-ray menus are BD-J/HDMV programs (licensed runtime); Dockflow lists titles/playlists and plays streams — menu execution is not available.',
    };
    if (has('BDSVM') || has('SLYVM')) {
      encryption = {
        status: 'bd-plus',
        detail:
          'BD+ protection structure present. Dockflow does not circumvent BD+; only unencrypted streams play.',
      };
    } else if (has('AACS')) {
      encryption = {
        status: 'aacs',
        detail:
          'AACS structure present. Commercial Blu-ray discs are AACS-encrypted and need licensed keys Dockflow does not ship; unencrypted/authored discs play. No circumvention is performed.',
      };
    }
  } else if (has('VIDEO_TS')) {
    kind = 'dvd';
    const byTitle = new Map<number, DiscEntry[]>();
    for (const e of norm) {
      const m = /^VIDEO_TS\/VTS_(\d+)_(\d+)\.VOB$/.exec(e.up);
      if (!m || m[2] === '0') continue; // _0 is the menu VOB
      const list = byTitle.get(Number(m[1])) ?? [];
      list.push(e);
      byTitle.set(Number(m[1]), list);
    }
    const sizes = [...byTitle.values()].map((l) => l.reduce((s, e) => s + e.sizeBytes, 0));
    const largest = Math.max(0, ...sizes);
    for (const [num, files] of [...byTitle.entries()].sort((a, b) => a[0] - b[0])) {
      const sorted = files.sort((a, b) => a.path.localeCompare(b.path));
      const size = sorted.reduce((s, e) => s + e.sizeBytes, 0);
      titles.push({
        id: `title-${num}`,
        kind: 'dvd-title',
        label: `Title ${num}`,
        files: sorted.map((e) => e.path),
        sizeBytes: size,
        mainFeature: size === largest && largest > 0,
        playable: true,
      });
    }
    menus = {
      present: norm.some((e) => /VIDEO_TS\/(VIDEO_TS|VTS_\d+_0)\.VOB$/.test(e.up)),
      status:
        'DVD menus (IFO navigation) are listed, not executed; titles play directly with their audio/subtitle streams, chapters come from the extracted title probe.',
    };
    encryption = {
      status: 'css-unknown',
      detail:
        'CSS encryption cannot be detected from a file listing. Unencrypted/authored DVDs play; CSS-encrypted commercial discs need licensed keys Dockflow does not ship. No circumvention is performed.',
    };
  } else if (has('SVCD') || has('MPEG2')) {
    kind = 'svcd';
    pushVcdTracks(norm, titles, /^MPEG2\/.*\.(MPG|MPEG)$/);
    menus = {
      present: has('SVCD'),
      status: 'SVCD playback-control menus are listed; tracks play directly.',
    };
  } else if (has('MPEGAV') || has('VCD')) {
    kind = 'vcd';
    pushVcdTracks(norm, titles, /^MPEGAV\/.*\.(DAT|MPG|MPEG)$/);
    menus = {
      present: has('VCD'),
      status: 'VCD playback-control menus are listed; tracks play directly.',
    };
  } else if (norm.some((e) => e.up.endsWith('.CDA'))) {
    kind = 'audiocd';
    for (const e of norm
      .filter((x) => x.up.endsWith('.CDA'))
      .sort((a, b) => a.up.localeCompare(b.up))) {
      titles.push({
        id: `track-${base(e.path)
          .replace(/\.CDA$/, '')
          .toLowerCase()}`,
        kind: 'audio-track',
        label: base(e.path),
        files: [e.path],
        sizeBytes: e.sizeBytes,
        mainFeature: false,
        playable: false,
      });
    }
    menus = {
      present: false,
      status:
        'Audio CD: track list from .cda entries; rip/playback needs the physical drive or a CUE+audio image.',
    };
  } else if (entries.length > 0) {
    kind = 'data';
  }

  return {
    kind,
    label,
    titles,
    entryCount: entries.length,
    totalBytes,
    menus,
    encryption,
    region:
      kind === 'dvd'
        ? 'Region coding lives in the IFO/disc, not the file listing; Dockflow does not enforce region coding on unencrypted titles.'
        : kind === 'bluray'
          ? 'Blu-ray region coding is enforced by licensed players; Dockflow does not enforce it on unencrypted streams.'
          : 'No region coding for this disc type.',
  };
}

function pushVcdTracks(
  norm: Array<DiscEntry & { up: string }>,
  titles: DiscTitle[],
  pattern: RegExp,
): void {
  const tracks = norm.filter((e) => pattern.test(e.up)).sort((a, b) => a.up.localeCompare(b.up));
  const largest = tracks.reduce((m, e) => Math.max(m, e.sizeBytes), 0);
  tracks.forEach((e, i) => {
    titles.push({
      id: `track-${i + 1}`,
      kind: 'vcd-track',
      label: `Track ${i + 1} (${base(e.path)})`,
      files: [e.path],
      sizeBytes: e.sizeBytes,
      mainFeature: e.sizeBytes === largest && largest > 0,
      playable: true,
    });
  });
}

// ------------------------------------------------------------ ISO9660 ----

export interface IsoVolume {
  label: string;
  blockSize: number;
  rootExtent: number;
  rootSize: number;
  joliet: boolean;
}

const u32le = (b: Uint8Array, o: number) =>
  (b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16) | (b[o + 3]! << 24)) >>> 0;
const u16le = (b: Uint8Array, o: number) => b[o]! | (b[o + 1]! << 8);

/** Parse one 2048-byte volume descriptor sector; null if not ISO9660. */
export function parseVolumeDescriptor(sector: Uint8Array): IsoVolume | null {
  if (sector.length < 2048) return null;
  const id = String.fromCharCode(...sector.slice(1, 6));
  if (id !== 'CD001') return null;
  const type = sector[0]!;
  if (type !== 1 && type !== 2) return null;
  // Joliet supplementary descriptors carry UCS-2 escape sequences %/@ %/C %/E.
  const esc = String.fromCharCode(...sector.slice(88, 91));
  const joliet = type === 2 && esc.startsWith('%/');
  const rawLabel = sector.slice(40, 72);
  const label = (joliet ? decodeUcs2(rawLabel) : String.fromCharCode(...rawLabel))
    .replace(/\0/g, ' ')
    .trim();
  const root = sector.slice(156, 190);
  return {
    label,
    blockSize: u16le(sector, 128) || 2048,
    rootExtent: u32le(root, 2),
    rootSize: u32le(root, 10),
    joliet,
  };
}

function decodeUcs2(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const code = (bytes[i]! << 8) | bytes[i + 1]!;
    if (code) out += String.fromCharCode(code);
  }
  return out;
}

export interface IsoDirEntry {
  name: string;
  extent: number;
  size: number;
  isDir: boolean;
}

/** Parse an ISO9660 directory extent (may span sectors; records never
 * cross a 2048 boundary — zero padding ends each sector). */
export function parseDirectoryRecords(data: Uint8Array, joliet: boolean): IsoDirEntry[] {
  const out: IsoDirEntry[] = [];
  let offset = 0;
  while (offset < data.length) {
    const len = data[offset]!;
    if (len === 0) {
      offset = (Math.floor(offset / 2048) + 1) * 2048;
      continue;
    }
    const rec = data.slice(offset, offset + len);
    if (rec.length < 34) break;
    const nameLen = rec[32]!;
    const rawName = rec.slice(33, 33 + nameLen);
    offset += len;
    if (nameLen === 1 && (rawName[0] === 0 || rawName[0] === 1)) continue; // . and ..
    let name = joliet ? decodeUcs2(rawName) : String.fromCharCode(...rawName);
    if (!joliet) name = name.replace(/;\d+$/, '').replace(/\.$/, '');
    if (!name) continue;
    out.push({
      name,
      extent: u32le(rec, 2),
      size: u32le(rec, 10),
      isDir: (rec[25]! & 2) !== 0,
    });
  }
  return out;
}

// ---------------------------------------------------------------- CUE ----

export interface CueTrack {
  number: number;
  title: string | null;
  performer: string | null;
  startSec: number;
}
export interface CueSheet {
  file: string | null;
  performer: string | null;
  title: string | null;
  tracks: CueTrack[];
}

const msfToSec = (m: number, s: number, f: number) => m * 60 + s + f / 75;

export function parseCueSheet(text: string): CueSheet {
  const sheet: CueSheet = { file: null, performer: null, title: null, tracks: [] };
  let current: CueTrack | null = null;
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    const quoted = (kw: string) => {
      const m = new RegExp(`^${kw}\\s+"([^"]*)"`, 'i').exec(trimmed);
      return m?.[1] ?? null;
    };
    if (/^FILE\s/i.test(trimmed)) sheet.file = quoted('FILE') ?? trimmed.split(/\s+/)[1] ?? null;
    else if (/^TRACK\s/i.test(trimmed)) {
      const num = Number(trimmed.split(/\s+/)[1] ?? sheet.tracks.length + 1);
      current = { number: num, title: null, performer: null, startSec: 0 };
      sheet.tracks.push(current);
    } else if (/^INDEX\s+0?1\s/i.test(trimmed) && current) {
      const msf = /(\d+):(\d+):(\d+)/.exec(trimmed);
      if (msf) current.startSec = msfToSec(Number(msf[1]), Number(msf[2]), Number(msf[3]));
    } else if (/^TITLE\s/i.test(trimmed)) {
      if (current) current.title = quoted('TITLE');
      else sheet.title = quoted('TITLE');
    } else if (/^PERFORMER\s/i.test(trimmed)) {
      if (current) current.performer = quoted('PERFORMER');
      else sheet.performer = quoted('PERFORMER');
    }
  }
  return sheet;
}

/** freedb/CDDB disc id from track start offsets (seconds) + total length. */
export function freedbDiscId(trackStartsSec: number[], totalSec: number): string {
  const digitSum = (n: number) =>
    String(n)
      .split('')
      .reduce((s, d) => s + Number(d), 0);
  const checksum = trackStartsSec.reduce((s, t) => s + digitSum(Math.floor(t) + 2), 0) % 255;
  const leadOut = Math.floor(totalSec) + 2;
  const first = Math.floor(trackStartsSec[0] ?? 0) + 2;
  const id = ((checksum << 24) | ((leadOut - first) << 8) | trackStartsSec.length) >>> 0;
  return id.toString(16).padStart(8, '0');
}

// ------------------------------------------------------------- extract ----

/** ffmpeg argv to extract a disc title into one playable file (stream
 * copy — chapters/audio/subtitle streams preserved where the container
 * allows). VOB parts join via the concat protocol. */
export function buildDiscExtractArgs(
  ffmpeg: string,
  absFiles: string[],
  outputPath: string,
): string[] {
  if (absFiles.length === 0) throw new Error('title has no files');
  const input = absFiles.length === 1 ? absFiles[0]! : `concat:${absFiles.join('|')}`;
  return [
    ffmpeg,
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-fflags',
    '+genpts',
    '-i',
    input,
    '-map',
    '0',
    '-c',
    'copy',
    '-avoid_negative_ts',
    'make_zero',
    '-map_chapters',
    '0',
    outputPath,
  ];
}

/** One audio-CD track out of a CUE+audio image, FLAC (lossless). */
export function buildAudioTrackArgs(
  ffmpeg: string,
  absAudio: string,
  startSec: number,
  endSec: number | null,
  outputPath: string,
): string[] {
  const args = [
    ffmpeg,
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-ss',
    startSec.toFixed(3),
    ...(endSec !== null && endSec > startSec ? ['-to', endSec.toFixed(3)] : []),
    '-i',
    absAudio,
    '-vn',
    '-c:a',
    'flac',
    outputPath,
  ];
  return args;
}

// ------------------------------------------------------------- capture ----

export type CaptureKind = 'camera' | 'screen' | 'microphone';
export type CapturePlatform = 'linux' | 'darwin' | 'win32';

export interface CaptureProfile {
  id: string;
  label: string;
  width: number;
  height: number;
  fps: number;
  videoBitrate: number;
  audioBitrate: number;
}
export const CAPTURE_PROFILES: CaptureProfile[] = [
  {
    id: '720p30',
    label: '720p · 30 fps',
    width: 1280,
    height: 720,
    fps: 30,
    videoBitrate: 4_000_000,
    audioBitrate: 128_000,
  },
  {
    id: '1080p30',
    label: '1080p · 30 fps',
    width: 1920,
    height: 1080,
    fps: 30,
    videoBitrate: 8_000_000,
    audioBitrate: 160_000,
  },
  {
    id: '1080p60',
    label: '1080p · 60 fps',
    width: 1920,
    height: 1080,
    fps: 60,
    videoBitrate: 12_000_000,
    audioBitrate: 160_000,
  },
  {
    id: '480p30',
    label: '480p · 30 fps',
    width: 854,
    height: 480,
    fps: 30,
    videoBitrate: 1_500_000,
    audioBitrate: 96_000,
  },
  {
    id: 'audio',
    label: 'Audio only',
    width: 0,
    height: 0,
    fps: 0,
    videoBitrate: 0,
    audioBitrate: 160_000,
  },
];

/** Device strings reach ffmpeg argv; keep them to known shapes. */
export function validateCaptureDevice(
  kind: CaptureKind,
  platform: CapturePlatform,
  device: string,
): string | null {
  if (kind === 'screen') {
    if (platform === 'linux')
      return /^:\d+(\.\d+)?(\+\d+,\d+)?$/.test(device) ? null : 'X11 display like :0.0';
    return device === '' || /^[\w .:-]{1,64}$/.test(device) ? null : 'screen device name';
  }
  if (platform === 'linux' && kind === 'camera')
    return /^\/dev\/video\d+$/.test(device) ? null : 'V4L2 device like /dev/video0';
  if (platform === 'linux' && kind === 'microphone')
    return /^(default|hw:\d+(,\d+)?|plughw:\d+(,\d+)?)$/.test(device)
      ? null
      : 'ALSA device like default or hw:0';
  return /^[\w .:/-]{1,96}$/.test(device) ? null : 'device name';
}

export interface CaptureRequest {
  kind: CaptureKind;
  platform: CapturePlatform;
  device: string;
  /** Optional second input: ALSA/AVFoundation audio alongside video. */
  audioDevice?: string | undefined;
  profile: CaptureProfile;
  durationSec: number | null;
  /** HLS playlist path (live preview) — segments land beside it. */
  playlistPath: string;
}

/** Server capture: ffmpeg device input → live HLS (preview + record;
 * stop remuxes segments to one file). Desktop streaming to sout is the
 * same session fed through the slice-4 stream-out path. */
export function buildCaptureArgs(ffmpeg: string, req: CaptureRequest): string[] {
  const p = req.profile;
  const args = [ffmpeg, '-hide_banner', '-loglevel', 'error', '-y'];
  const videoSize = p.width ? ['-video_size', `${p.width}x${p.height}`] : [];
  const frameRate = p.fps ? ['-framerate', String(p.fps)] : [];

  if (req.platform === 'linux') {
    if (req.kind === 'camera')
      args.push('-f', 'v4l2', ...videoSize, ...frameRate, '-i', req.device);
    else if (req.kind === 'screen')
      args.push('-f', 'x11grab', ...videoSize, ...frameRate, '-i', req.device || ':0.0');
    else args.push('-f', 'alsa', '-i', req.device || 'default');
    if (req.kind !== 'microphone' && req.audioDevice)
      args.push('-f', 'alsa', '-i', req.audioDevice);
  } else if (req.platform === 'darwin') {
    const input =
      req.kind === 'microphone'
        ? `none:${req.device || '0'}`
        : `${req.device || '0'}:${req.audioDevice ?? 'none'}`;
    args.push('-f', 'avfoundation', ...frameRate, '-i', input);
  } else {
    if (req.kind === 'screen') args.push('-f', 'gdigrab', ...frameRate, '-i', 'desktop');
    else
      args.push('-f', 'dshow', '-i', `${req.kind === 'camera' ? 'video' : 'audio'}=${req.device}`);
    if (req.kind === 'camera' && req.audioDevice)
      args.push('-f', 'dshow', '-i', `audio=${req.audioDevice}`);
  }

  if (req.durationSec) args.push('-t', String(req.durationSec));
  if (req.kind === 'microphone' || p.id === 'audio') {
    args.push('-vn', '-c:a', 'aac', '-b:a', String(p.audioBitrate), '-ac', '2');
  } else {
    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p',
      '-b:v',
      String(p.videoBitrate),
      '-g',
      String(Math.max(30, p.fps * 2)),
      '-c:a',
      'aac',
      '-b:a',
      String(p.audioBitrate),
      '-ac',
      '2',
    );
  }
  const segPattern = req.playlistPath.replace(/index\.m3u8$/, 'seg%05d.ts');
  args.push(
    '-f',
    'hls',
    '-hls_time',
    '2',
    '-hls_list_size',
    '0',
    '-hls_segment_filename',
    segPattern,
    req.playlistPath,
  );
  return args;
}
