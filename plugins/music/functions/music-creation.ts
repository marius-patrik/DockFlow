/**
 * Music slice 13: DJ creation tools — pure planning logic for
 * server-side trim/convert, sample/ringtone clips and
 * playlist-to-mixtape export (.agents/notes/plans/music-app.md). The server
 * (`packages/server/src/music-creation.ts`) executes these plans with ffmpeg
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
