/**
 * Video slice 6 pure logic (.agents/requirements/video-player.md §9.6): disc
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
// ------------------------------------------------------------ ISO9660 ----

export interface IsoVolume {
  label: string;
  blockSize: number;
  rootExtent: number;
  rootSize: number;
  joliet: boolean;
}
export interface IsoDirEntry {
  name: string;
  extent: number;
  size: number;
  isDir: boolean;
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
