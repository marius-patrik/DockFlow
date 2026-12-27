/**
 * Music slice 13: DJ creation tools — pure planning logic for
 * server-side trim/convert, sample/ringtone clips and
 * playlist-to-mixtape export (docs/plans/music-app.md). The server
 * (`src/server/music-creation.ts`) executes these plans with ffmpeg
 * argv arrays; everything here is deterministic and unit-tested.
 */

export const MUSIC_EXPORT_FORMATS = ['mp3', 'm4a', 'flac', 'ogg', 'opus', 'wav'] as const;
export type MusicExportFormat = (typeof MUSIC_EXPORT_FORMATS)[number];

export interface ExportFormatSpec {
  extension: string;
  mimeType: string;
  /** ffmpeg encoder name. */
  codec: string;
  lossless: boolean;
  /** Default bitrate for lossy formats, kbps. */
  defaultBitrateKbps: number | null;
  /** Whether the container carries chapter markers. */
  chapters: boolean;
}

export const EXPORT_FORMAT_SPECS: Record<MusicExportFormat, ExportFormatSpec> = {
  mp3: {
    extension: 'mp3',
    mimeType: 'audio/mpeg',
    codec: 'libmp3lame',
    lossless: false,
    defaultBitrateKbps: 320,
    chapters: true,
  },
  m4a: {
    extension: 'm4a',
    mimeType: 'audio/mp4',
    codec: 'aac',
    lossless: false,
    defaultBitrateKbps: 256,
    chapters: true,
  },
  flac: {
    extension: 'flac',
    mimeType: 'audio/flac',
    codec: 'flac',
    lossless: true,
    defaultBitrateKbps: null,
    chapters: false,
  },
  ogg: {
    extension: 'ogg',
    mimeType: 'audio/ogg',
    codec: 'libvorbis',
    lossless: false,
    defaultBitrateKbps: 256,
    chapters: false,
  },
  opus: {
    extension: 'opus',
    mimeType: 'audio/opus',
    codec: 'libopus',
    lossless: false,
    defaultBitrateKbps: 192,
    chapters: false,
  },
  wav: {
    extension: 'wav',
    mimeType: 'audio/wav',
    codec: 'pcm_s16le',
    lossless: true,
    defaultBitrateKbps: null,
    chapters: false,
  },
};

export function isMusicExportFormat(value: string): value is MusicExportFormat {
  return (MUSIC_EXPORT_FORMATS as readonly string[]).includes(value);
}

/** Encoder argv fragment for a format at an optional bitrate. */
export function encoderArgs(format: MusicExportFormat, bitrateKbps?: number | null): string[] {
  const spec = EXPORT_FORMAT_SPECS[format];
  const args = ['-c:a', spec.codec];
  if (!spec.lossless) {
    const kbps = Math.min(
      512,
      Math.max(32, Math.round(bitrateKbps ?? spec.defaultBitrateKbps ?? 256)),
    );
    args.push('-b:a', `${kbps}k`);
  }
  if (format === 'm4a') args.push('-movflags', '+faststart');
  return args;
}

export type ClipKind = 'clip' | 'ringtone' | 'sample';

/** Maximum clip length per kind, seconds (ringtone = phone limit). */
export const CLIP_MAX_SEC: Record<ClipKind, number> = {
  clip: 3600,
  ringtone: 40,
  sample: 120,
};

export interface ClipRequest {
  kind: ClipKind;
  startSec: number;
  /** Null = to the end of the track (still capped per kind). */
  endSec: number | null;
  fadeInSec: number;
  fadeOutSec: number;
  normalise: boolean;
}

export interface ClipPlan {
  kind: ClipKind;
  startSec: number;
  durationSec: number;
  fadeInSec: number;
  fadeOutSec: number;
  normalise: boolean;
  /** True when the request was shortened by the per-kind cap. */
  capped: boolean;
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

/**
 * Normalise a clip request against the track duration: clamps the
 * window inside the track, caps length per kind, and shrinks fades so
 * fade-in + fade-out never exceed the clip.
 */
export function planClip(request: ClipRequest, trackDurationSec: number | null): ClipPlan {
  const duration = trackDurationSec && trackDurationSec > 0 ? trackDurationSec : null;
  let startSec = Math.max(0, finiteOr(request.startSec, 0));
  if (duration !== null) startSec = Math.min(startSec, Math.max(0, duration - 0.1));
  const requestedEnd =
    request.endSec !== null && Number.isFinite(request.endSec) && request.endSec > startSec
      ? request.endSec
      : (duration ?? startSec + CLIP_MAX_SEC[request.kind]);
  let durationSec = requestedEnd - startSec;
  if (duration !== null) durationSec = Math.min(durationSec, duration - startSec);
  const cap = CLIP_MAX_SEC[request.kind];
  const capped = durationSec > cap;
  durationSec = Math.max(0.1, Math.min(durationSec, cap));
  let fadeInSec = Math.min(Math.max(0, finiteOr(request.fadeInSec, 0)), durationSec);
  let fadeOutSec = Math.min(Math.max(0, finiteOr(request.fadeOutSec, 0)), durationSec);
  if (fadeInSec + fadeOutSec > durationSec) {
    const scale = durationSec / (fadeInSec + fadeOutSec);
    fadeInSec *= scale;
    fadeOutSec *= scale;
  }
  return {
    kind: request.kind,
    startSec: round3(startSec),
    durationSec: round3(durationSec),
    fadeInSec: round3(fadeInSec),
    fadeOutSec: round3(fadeOutSec),
    normalise: request.normalise,
    capped,
  };
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Audio filter chain for a clip/convert: optional loudness
 * normalisation to the streaming target (-14 LUFS, -1 dBTP, matching
 * slice-11 analysis) then fades. Returns null when no filter needed.
 */
export function clipFilterChain(
  plan: Pick<ClipPlan, 'durationSec' | 'fadeInSec' | 'fadeOutSec' | 'normalise'>,
): string | null {
  const filters: string[] = [];
  if (plan.normalise) filters.push('loudnorm=I=-14:TP=-1:LRA=11');
  if (plan.fadeInSec > 0) filters.push(`afade=t=in:st=0:d=${plan.fadeInSec}`);
  if (plan.fadeOutSec > 0) {
    const start = Math.max(0, round3(plan.durationSec - plan.fadeOutSec));
    filters.push(`afade=t=out:st=${start}:d=${plan.fadeOutSec}`);
  }
  return filters.length ? filters.join(',') : null;
}

/** Filesystem-safe export filename stem from artist/title. */
export function exportFilenameStem(artist: string, title: string, suffix: string): string {
  const base = [artist.trim(), title.trim()].filter(Boolean).join(' - ') || 'track';
  const cleaned = base
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\- ]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80)
    .replace(/-+$/, '');
  const cleanSuffix = suffix.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '');
  return cleanSuffix ? `${cleaned || 'track'}-${cleanSuffix}` : cleaned || 'track';
}

export interface MixtapeTrack {
  title: string;
  artist: string;
  durationSec: number;
}

export interface MixtapeChapter {
  index: number;
  title: string;
  artist: string;
  startSec: number;
  endSec: number;
}

export interface MixtapePlan {
  chapters: MixtapeChapter[];
  totalSec: number;
  crossfadeSec: number;
  /** ffmpeg filter_complex graph producing [out]. */
  filterComplex: string;
}

/**
 * Plan a playlist-to-mixtape render: tracks concatenated, optionally
 * crossfaded (equal-power `acrossfade`) and loudness-normalised per
 * track, with chapter timings that account for the overlaps.
 */
export function planMixtape(
  tracks: MixtapeTrack[],
  options: { crossfadeSec: number; normalise: boolean },
): MixtapePlan {
  const usable = tracks.filter((track) => track.durationSec > 0.1);
  if (!usable.length) throw new Error('Mixtape needs at least one track with a duration');
  const shortest = Math.min(...usable.map((track) => track.durationSec));
  const crossfadeSec =
    usable.length > 1
      ? round3(Math.min(Math.max(0, finiteOr(options.crossfadeSec, 0)), shortest / 2, 30))
      : 0;

  const chapters: MixtapeChapter[] = [];
  let cursor = 0;
  usable.forEach((track, index) => {
    const startSec = round3(cursor);
    const endSec = round3(cursor + track.durationSec);
    chapters.push({ index, title: track.title, artist: track.artist, startSec, endSec });
    cursor = endSec - (index < usable.length - 1 ? crossfadeSec : 0);
  });
  const totalSec = chapters[chapters.length - 1]?.endSec ?? 0;

  const prep = usable.map((_, index) => {
    const chain = ['aresample=44100', 'aformat=sample_fmts=fltp:channel_layouts=stereo'];
    if (options.normalise) chain.push('loudnorm=I=-14:TP=-1:LRA=11');
    return `[${index}:a]${chain.join(',')}[a${index}]`;
  });
  const joins: string[] = [];
  if (usable.length === 1) {
    joins.push('[a0]anull[out]');
  } else if (crossfadeSec > 0) {
    let current = 'a0';
    for (let index = 1; index < usable.length; index += 1) {
      const label = index === usable.length - 1 ? 'out' : `x${index}`;
      joins.push(`[${current}][a${index}]acrossfade=d=${crossfadeSec}:c1=qsin:c2=qsin[${label}]`);
      current = label;
    }
  } else {
    const inputs = usable.map((_, index) => `[a${index}]`).join('');
    joins.push(`${inputs}concat=n=${usable.length}:v=0:a=1[out]`);
  }
  return { chapters, totalSec, crossfadeSec, filterComplex: [...prep, ...joins].join(';') };
}

/** ffmetadata document carrying the mixtape chapters. */
export function mixtapeFfmetadata(plan: MixtapePlan, title: string): string {
  const escapeValue = (value: string) => value.replace(/([=;#\\\n])/g, '\\$1');
  const lines = [';FFMETADATA1', `title=${escapeValue(title)}`, 'artist=Dockflow mixtape'];
  for (const chapter of plan.chapters) {
    lines.push(
      '[CHAPTER]',
      'TIMEBASE=1/1000',
      `START=${Math.round(chapter.startSec * 1000)}`,
      `END=${Math.round(chapter.endSec * 1000)}`,
      `title=${escapeValue(chapter.artist ? `${chapter.artist} - ${chapter.title}` : chapter.title)}`,
    );
  }
  return `${lines.join('\n')}\n`;
}

/** CUE sheet for the mixtape (companion to formats without chapters). */
export function mixtapeCueSheet(plan: MixtapePlan, title: string, filename: string): string {
  const quote = (value: string) => `"${value.replace(/"/g, "'")}"`;
  const stamp = (sec: number) => {
    const minutes = Math.floor(sec / 60);
    const seconds = Math.floor(sec % 60);
    const frames = Math.floor((sec % 1) * 75);
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
  };
  const lines = [`TITLE ${quote(title)}`, `FILE ${quote(filename)} WAVE`];
  for (const chapter of plan.chapters) {
    lines.push(
      `  TRACK ${String(chapter.index + 1).padStart(2, '0')} AUDIO`,
      `    TITLE ${quote(chapter.title)}`,
      `    PERFORMER ${quote(chapter.artist || 'Unknown artist')}`,
      `    INDEX 01 ${stamp(chapter.startSec)}`,
    );
  }
  return `${lines.join('\n')}\n`;
}

/** Human duration for export readouts: m:ss or h:mm:ss. */
export function formatExportDuration(totalSec: number): string {
  const sec = Math.max(0, Math.round(totalSec));
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;
  const mm = hours ? String(minutes).padStart(2, '0') : String(minutes);
  return `${hours ? `${hours}:` : ''}${mm}:${String(seconds).padStart(2, '0')}`;
}
