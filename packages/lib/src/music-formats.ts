/**
 * Music slice 28: formats & codecs engine
 * (.agents/requirements/music-formats.md). Pure data + decisions: the format
 * catalogue with playback routes, quality badges, transcode
 * profiles, adaptive-quality choice, CUE-sheet virtual tracks,
 * chapter normalisation, and channel-layout/downmix decisions.
 * Server probing/rendering lives in packages/server/src/music-formats.ts.
 */

export type PlaybackRoute = 'native' | 'transcode' | 'render' | 'status';

export interface AudioFormat {
  id: string;
  label: string;
  extensions: string[];
  mime: string;
  /** ffprobe codec_name values that identify this format. */
  codecs: string[];
  lossless: boolean;
  route: PlaybackRoute;
  /** Server remux can stream-copy tags into this container. */
  tagWriteback: boolean;
  note: string;
}

export const AUDIO_FORMATS: AudioFormat[] = [
  {
    id: 'mp3',
    label: 'MP3',
    extensions: ['mp3'],
    mime: 'audio/mpeg',
    codecs: ['mp3'],
    lossless: false,
    route: 'native',
    tagWriteback: true,
    note: 'Browser-native.',
  },
  {
    id: 'aac',
    label: 'AAC / M4A',
    extensions: ['m4a', 'aac', 'mp4', 'm4b'],
    mime: 'audio/mp4',
    codecs: ['aac'],
    lossless: false,
    route: 'native',
    tagWriteback: true,
    note: 'Browser-native.',
  },
  {
    id: 'alac',
    label: 'ALAC',
    extensions: ['m4a'],
    mime: 'audio/mp4',
    codecs: ['alac'],
    lossless: true,
    route: 'transcode',
    tagWriteback: false,
    note: 'Server transcode outside Safari.',
  },
  {
    id: 'flac',
    label: 'FLAC',
    extensions: ['flac'],
    mime: 'audio/flac',
    codecs: ['flac'],
    lossless: true,
    route: 'native',
    tagWriteback: true,
    note: 'Browser-native incl. 24-bit/192 kHz.',
  },
  {
    id: 'wav',
    label: 'WAV',
    extensions: ['wav', 'wave'],
    mime: 'audio/wav',
    codecs: ['pcm_s16le', 'pcm_s24le', 'pcm_s32le', 'pcm_f32le', 'pcm_u8'],
    lossless: true,
    route: 'native',
    tagWriteback: true,
    note: 'Browser-native PCM.',
  },
  {
    id: 'aiff',
    label: 'AIFF',
    extensions: ['aiff', 'aif'],
    mime: 'audio/aiff',
    codecs: ['pcm_s16be', 'pcm_s24be', 'pcm_s32be'],
    lossless: true,
    route: 'transcode',
    tagWriteback: true,
    note: 'Server transcode outside Safari.',
  },
  {
    id: 'vorbis',
    label: 'Ogg Vorbis',
    extensions: ['ogg', 'oga'],
    mime: 'audio/ogg',
    codecs: ['vorbis'],
    lossless: false,
    route: 'native',
    tagWriteback: true,
    note: 'Browser-native outside Safari.',
  },
  {
    id: 'opus',
    label: 'Opus',
    extensions: ['opus', 'ogg'],
    mime: 'audio/opus',
    codecs: ['opus'],
    lossless: false,
    route: 'native',
    tagWriteback: true,
    note: 'Browser-native outside Safari.',
  },
  {
    id: 'webm',
    label: 'WebM audio',
    extensions: ['webm'],
    mime: 'audio/webm',
    codecs: ['opus', 'vorbis'],
    lossless: false,
    route: 'native',
    tagWriteback: true,
    note: 'Browser-native outside Safari.',
  },
  {
    id: 'wma',
    label: 'WMA',
    extensions: ['wma', 'asf'],
    mime: 'audio/x-ms-wma',
    codecs: ['wmav1', 'wmav2', 'wmapro', 'wmalossless'],
    lossless: false,
    route: 'transcode',
    tagWriteback: true,
    note: 'Server transcode via ffmpeg.',
  },
  {
    id: 'ape',
    label: "APE / Monkey's Audio",
    extensions: ['ape'],
    mime: 'audio/x-ape',
    codecs: ['ape'],
    lossless: true,
    route: 'transcode',
    tagWriteback: true,
    note: 'Server transcode via ffmpeg.',
  },
  {
    id: 'musepack',
    label: 'Musepack',
    extensions: ['mpc', 'mp+', 'mpp'],
    mime: 'audio/x-musepack',
    codecs: ['mpc7', 'mpc8'],
    lossless: false,
    route: 'transcode',
    tagWriteback: true,
    note: 'Server transcode via ffmpeg.',
  },
  {
    id: 'wavpack',
    label: 'WavPack',
    extensions: ['wv'],
    mime: 'audio/x-wavpack',
    codecs: ['wavpack'],
    lossless: true,
    route: 'transcode',
    tagWriteback: true,
    note: 'Server transcode via ffmpeg.',
  },
  {
    id: 'tak',
    label: 'TAK',
    extensions: ['tak'],
    mime: 'audio/x-tak',
    codecs: ['tak'],
    lossless: true,
    route: 'status',
    tagWriteback: false,
    note: 'Decode depends on the ffmpeg build; stated, never faked.',
  },
  {
    id: 'tta',
    label: 'TTA',
    extensions: ['tta'],
    mime: 'audio/x-tta',
    codecs: ['tta'],
    lossless: true,
    route: 'transcode',
    tagWriteback: true,
    note: 'Server transcode via ffmpeg.',
  },
  {
    id: 'dsd',
    label: 'DSD (DSF/DFF)',
    extensions: ['dsf', 'dff'],
    mime: 'audio/x-dsd',
    codecs: ['dsd_lsbf', 'dsd_msbf', 'dsd_lsbf_planar', 'dsd_msbf_planar'],
    lossless: true,
    route: 'transcode',
    tagWriteback: true,
    note: 'Server transcode to PCM via ffmpeg.',
  },
  {
    id: 'midi',
    label: 'MIDI',
    extensions: ['mid', 'midi', 'kar'],
    mime: 'audio/midi',
    codecs: ['midi'],
    lossless: false,
    route: 'render',
    tagWriteback: false,
    note: 'Needs a server synth (dependency decision).',
  },
  {
    id: 'tracker',
    label: 'Tracker module',
    extensions: ['mod', 'xm', 'it', 's3m'],
    mime: 'audio/x-mod',
    codecs: ['mod', 'xm', 'it', 's3m'],
    lossless: false,
    route: 'render',
    tagWriteback: false,
    note: 'Needs a server module renderer (dependency decision).',
  },
  {
    id: 'shorten',
    label: 'Shorten',
    extensions: ['shn'],
    mime: 'audio/x-shorten',
    codecs: ['shorten'],
    lossless: true,
    route: 'transcode',
    tagWriteback: false,
    note: 'Server transcode via ffmpeg.',
  },
  {
    id: 'matroska',
    label: 'Matroska audio',
    extensions: ['mka'],
    mime: 'audio/x-matroska',
    codecs: [],
    lossless: false,
    route: 'transcode',
    tagWriteback: true,
    note: 'Container; codec decided by probe, server transcode.',
  },
  {
    id: 'cue',
    label: 'CUE sheet album',
    extensions: ['cue'],
    mime: 'text/plain',
    codecs: [],
    lossless: false,
    route: 'status',
    tagWriteback: false,
    note: 'Virtual tracks parsed; import wiring is the follow-up.',
  },
];

/**
 * Derived projections (#1730): every audio extension list in the
 * codebase derives from the catalogue above — scan/ingest, client
 * residency, tag write-back, acquisition/archive link filters and
 * lossless checks were nine hand lists that had diverged (missing
 * tak/shn/mka/wave, 'alac' listed as an extension, lossless sets
 * disagreeing on tta/dsd/tak).
 */

/** Extensions that are video containers or non-audio sidecars even
 *  though a catalogue format can live in them: classified by the
 *  video/playlist paths, never ingested as audio tracks. */
const NON_AUDIO_EXTENSIONS = new Set(['mp4', 'asf', 'cue']);
const NON_TRACK_FORMATS = new Set(['cue', 'midi', 'tracker']);

function derivedExtensions(include: (format: AudioFormat) => boolean): string[] {
  return [
    ...new Set(
      AUDIO_FORMATS.filter(include).flatMap((format) =>
        format.extensions.filter((ext) => !NON_AUDIO_EXTENSIONS.has(ext)),
      ),
    ),
  ];
}

/** Every file extension ingested/scanned as an audio track. */
export const AUDIO_FILE_EXTENSIONS: readonly string[] = derivedExtensions(
  (format) => !NON_TRACK_FORMATS.has(format.id),
);

/** Extensions the server remux can stream-copy tags into (mp4 is a
 *  tag container here even though it is never ingested as audio). */
export const TAG_WRITEBACK_EXTENSIONS: readonly string[] = [
  ...new Set(
    AUDIO_FORMATS.filter((format) => format.tagWriteback).flatMap((format) =>
      format.extensions.filter((ext) => ext !== 'asf'),
    ),
  ),
];

/** Extensions playable without server transcode (route 'native'). */
export const NATIVE_AUDIO_EXTENSIONS: readonly string[] = derivedExtensions(
  (format) => format.route === 'native',
);

function extensionPattern(extensions: readonly string[]): RegExp {
  const escaped = extensions.map((ext) => ext.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`\\.(${escaped.join('|')})(\\?|#|$)`, 'i');
}

/** Direct-link audio filter for acquisition classification. */
export const AUDIO_FILE_PATTERN: RegExp = extensionPattern(AUDIO_FILE_EXTENSIONS);

/** Archive-item playable-file filter (browser-native formats). */
export const NATIVE_AUDIO_PATTERN: RegExp = extensionPattern(NATIVE_AUDIO_EXTENSIONS);

/**
 * Lossless check for a stored format string (catalogue id, file
 * extension or ffprobe codec, dot/case tolerant). One definition:
 * the catalogue's lossless flag.
 */
export function isLosslessFormat(format: string | null | undefined): boolean {
  const key = (format ?? '').trim().toLowerCase().replace(/^\./, '');
  if (!key) return false;
  const hit = AUDIO_FORMATS.find(
    (entry) => entry.id === key || entry.extensions.includes(key) || entry.codecs.includes(key),
  );
  return hit?.lossless ?? false;
}

export const byId = new Map(AUDIO_FORMATS.map((format) => [format.id, format]));

/** Resolve a stored track to a catalogue entry. ffprobe codec wins
 *  (it disambiguates ALAC vs AAC in .m4a), then file extension,
 *  then the stored format string. Junk resolves to null. */
export function classifyAudioFormat(input: {
  format?: string | null | undefined;
  fileName?: string | null | undefined;
  codec?: string | null | undefined;
}): AudioFormat | null {
  const codec = input.codec?.trim().toLowerCase();
  if (codec) {
    // Exact codec match; ALAC/DSD etc. must win over container mates.
    const hit = AUDIO_FORMATS.find((format) => format.codecs.includes(codec));
    if (hit) return hit;
  }
  const name = input.fileName?.trim().toLowerCase() ?? '';
  const ext = name.includes('.') ? name.split('.').pop() : undefined;
  if (ext) {
    const hit = AUDIO_FORMATS.find((format) => format.extensions.includes(ext));
    if (hit) return hit;
  }
  const stored = input.format?.trim().toLowerCase();
  if (stored) {
    if (byId.has(stored)) return byId.get(stored) ?? null;
    const hit = AUDIO_FORMATS.find(
      (format) =>
        format.extensions.includes(stored) ||
        format.codecs.includes(stored) ||
        format.label.toLowerCase() === stored,
    );
    if (hit) return hit;
  }
  return null;
}

export interface QualityBadge {
  kind: 'hi-res-lossless' | 'lossless' | 'lossy' | 'unknown';
  label: string;
  hiRes: boolean;
}

/** Lossless/hi-res/lossy badge from format + probe numbers. */
export function qualityBadge(input: {
  formatId?: string | null | undefined;
  bitDepth?: number | null | undefined;
  sampleRateHz?: number | null | undefined;
  bitrateKbps?: number | null | undefined;
}): QualityBadge {
  const format = input.formatId ? byId.get(input.formatId) : undefined;
  if (!format) return { kind: 'unknown', label: 'Unknown quality', hiRes: false };
  const depth = input.bitDepth && input.bitDepth > 0 ? input.bitDepth : null;
  const rate = input.sampleRateHz && input.sampleRateHz > 0 ? input.sampleRateHz : null;
  if (format.lossless) {
    const hiRes = (depth !== null && depth > 16) || (rate !== null && rate > 48_000);
    const detail = [
      depth ? `${depth}-bit` : null,
      rate ? `${Math.round(rate / 100) / 10} kHz` : null,
    ]
      .filter(Boolean)
      .join('/');
    return {
      kind: hiRes ? 'hi-res-lossless' : 'lossless',
      label: `${hiRes ? 'Hi-Res Lossless' : 'Lossless'} ${format.label}${detail ? ` ${detail}` : ''}`,
      hiRes,
    };
  }
  const bitrate =
    input.bitrateKbps && input.bitrateKbps > 0 ? ` ${Math.round(input.bitrateKbps)} kbps` : '';
  return { kind: 'lossy', label: `${format.label}${bitrate}`, hiRes: false };
}

export interface TranscodeProfile {
  id: string;
  label: string;
  codec: 'copy' | 'libopus' | 'aac' | 'libmp3lame';
  bitrateKbps: number | null;
  extension: string;
  mime: string;
}

const profile = (
  id: string,
  label: string,
  codec: TranscodeProfile['codec'],
  bitrateKbps: number | null,
  extension: string,
  mime: string,
): TranscodeProfile => ({ id, label, codec, bitrateKbps, extension, mime });

export const TRANSCODE_PROFILES: TranscodeProfile[] = [
  profile('original', 'Original', 'copy', null, '', ''),
  ...[320, 256, 192, 128, 96].map((kbps) =>
    profile(`opus-${kbps}`, `Opus ${kbps} kbps`, 'libopus', kbps, 'opus', 'audio/opus'),
  ),
  ...[320, 256, 192, 128, 96].map((kbps) =>
    profile(`aac-${kbps}`, `AAC ${kbps} kbps`, 'aac', kbps, 'm4a', 'audio/mp4'),
  ),
  ...[320, 256, 192, 128, 96].map((kbps) =>
    profile(`mp3-${kbps}`, `MP3 ${kbps} kbps`, 'libmp3lame', kbps, 'mp3', 'audio/mpeg'),
  ),
];

export function transcodeProfile(id: string): TranscodeProfile | null {
  return TRANSCODE_PROFILES.find((entry) => entry.id === id) ?? null;
}

export interface TranscodePlan {
  profile: TranscodeProfile;
  ffmpegArgs: string[];
  estimatedBytes: number | null;
  warning: string | null;
}

/** ffmpeg plan for one profile; warns instead of pretending a
 *  higher bitrate improves a lossy source. */
export function transcodePlan(
  profileId: string,
  source: {
    durationMs?: number | null | undefined;
    bitrateKbps?: number | null | undefined;
    lossless?: boolean | undefined;
  },
): TranscodePlan | null {
  const chosen = transcodeProfile(profileId);
  if (!chosen) return null;
  if (chosen.codec === 'copy') {
    return { profile: chosen, ffmpegArgs: ['-c:a', 'copy'], estimatedBytes: null, warning: null };
  }
  const kbps = chosen.bitrateKbps ?? 192;
  const estimatedBytes =
    source.durationMs && source.durationMs > 0
      ? Math.round(((kbps * 1000) / 8) * (source.durationMs / 1000))
      : null;
  const warning =
    source.lossless === false && source.bitrateKbps && kbps > source.bitrateKbps
      ? `Source is ${Math.round(source.bitrateKbps)} kbps lossy; ${kbps} kbps adds size, not quality.`
      : null;
  return {
    profile: chosen,
    ffmpegArgs: ['-vn', '-c:a', chosen.codec, '-b:a', `${kbps}k`],
    estimatedBytes,
    warning,
  };
}

/** Network-aware profile choice (Network Information API inputs). */
export function adaptiveProfile(input: {
  effectiveType?: string | null | undefined;
  saveData?: boolean | null | undefined;
  downlinkMbps?: number | null | undefined;
  preferred?: string | null | undefined;
}): { profileId: string; reason: string } {
  const preferred =
    input.preferred && transcodeProfile(input.preferred) ? input.preferred : 'original';
  if (input.saveData) return { profileId: 'opus-96', reason: 'Data saver is on.' };
  const type = input.effectiveType?.toLowerCase() ?? '';
  if (type === 'slow-2g' || type === '2g') {
    return { profileId: 'opus-96', reason: `Connection is ${type}.` };
  }
  if (type === '3g') return { profileId: 'opus-128', reason: 'Connection is 3g.' };
  const downlink = input.downlinkMbps;
  if (typeof downlink === 'number' && Number.isFinite(downlink) && downlink > 0) {
    if (downlink < 0.5) return { profileId: 'opus-96', reason: `Downlink ~${downlink} Mbps.` };
    if (downlink < 1.5) return { profileId: 'opus-192', reason: `Downlink ~${downlink} Mbps.` };
  }
  return { profileId: preferred, reason: 'Connection can carry the preferred quality.' };
}

export interface CueTrack {
  number: number;
  title: string;
  performer: string;
  startMs: number;
  endMs: number | null;
}

export interface CueSheet {
  album: string;
  performer: string;
  file: string;
  tracks: CueTrack[];
}

function cueTime(value: string): number | null {
  const match = value.trim().match(/^(\d+):(\d{1,2}):(\d{1,2})$/);
  if (!match) return null;
  const [, minutes, seconds, frames] = match;
  return (Number(minutes) * 60 + Number(seconds)) * 1000 + Math.round((Number(frames) / 75) * 1000);
}

function cueQuoted(line: string): string {
  const match = line.match(/"([^"]*)"/);
  if (match) return match[1] ?? '';
  return line.replace(/^\S+\s+/, '').trim();
}

/** Parse a CUE sheet into virtual tracks. INDEX 01 is the track
 *  start; INDEX 00 (pregap) ends the previous track. */
export function parseCueSheet(text: string): CueSheet {
  const sheet: CueSheet = { album: '', performer: '', file: '', tracks: [] };
  let current: (CueTrack & { pregapMs: number | null }) | null = null;
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const upper = line.toUpperCase();
    if (upper.startsWith('FILE ')) {
      sheet.file = cueQuoted(line);
    } else if (upper.startsWith('TRACK ')) {
      const number = Number(line.split(/\s+/)[1]);
      current = {
        number: Number.isFinite(number) ? number : sheet.tracks.length + 1,
        title: '',
        performer: '',
        startMs: 0,
        endMs: null,
        pregapMs: null,
      };
      sheet.tracks.push(current);
    } else if (upper.startsWith('TITLE ')) {
      if (current) current.title = cueQuoted(line);
      else sheet.album = cueQuoted(line);
    } else if (upper.startsWith('PERFORMER ')) {
      if (current) current.performer = cueQuoted(line);
      else sheet.performer = cueQuoted(line);
    } else if (upper.startsWith('INDEX ') && current) {
      const parts = line.split(/\s+/);
      const at = cueTime(parts[2] ?? '');
      if (at === null) continue;
      if (parts[1] === '01') current.startMs = at;
      else if (parts[1] === '00') current.pregapMs = at;
    }
  }
  sheet.tracks.sort((a, b) => a.number - b.number);
  for (let index = 0; index < sheet.tracks.length; index += 1) {
    const track = sheet.tracks[index] as CueTrack & { pregapMs: number | null };
    const next = sheet.tracks[index + 1] as (CueTrack & { pregapMs: number | null }) | undefined;
    track.endMs = next ? (next.pregapMs ?? next.startMs) : null;
    if (!track.title) track.title = `Track ${track.number}`;
    if (!track.performer) track.performer = sheet.performer;
    delete (track as { pregapMs?: number | null }).pregapMs;
  }
  return sheet;
}

export interface AudioChapter {
  title: string;
  startMs: number;
  endMs: number | null;
}

/** Normalise ffprobe chapters (seconds as strings) for display. */
export function normaliseChapters(raw: unknown): AudioChapter[] {
  if (!Array.isArray(raw)) return [];
  const chapters: AudioChapter[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const start = Number(record.start_time);
    if (!Number.isFinite(start) || start < 0) continue;
    const end = Number(record.end_time);
    const tags =
      record.tags && typeof record.tags === 'object'
        ? (record.tags as Record<string, unknown>)
        : {};
    chapters.push({
      title: typeof tags.title === 'string' && tags.title ? tags.title : '',
      startMs: Math.round(start * 1000),
      endMs: Number.isFinite(end) && end > start ? Math.round(end * 1000) : null,
    });
  }
  chapters.sort((a, b) => a.startMs - b.startMs);
  chapters.forEach((chapter, index) => {
    if (!chapter.title) chapter.title = `Chapter ${index + 1}`;
  });
  return chapters;
}

/** Channel layout naming + stereo-downmix decision. */
export function channelLayout(channels: number | null | undefined): {
  label: string;
  downmixToStereo: boolean;
} {
  switch (channels) {
    case 1:
      return { label: 'Mono', downmixToStereo: false };
    case 2:
      return { label: 'Stereo', downmixToStereo: false };
    case 6:
      return { label: '5.1', downmixToStereo: true };
    case 8:
      return { label: '7.1', downmixToStereo: true };
    default:
      return {
        label: channels && channels > 0 ? `${channels} channels` : 'Unknown channels',
        downmixToStereo: Boolean(channels && channels > 2),
      };
  }
}
