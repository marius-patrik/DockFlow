/**
 * Video containers & formats engine (VLC parity §2, slice 37): the
 * single catalogue of every container family the player opens, plus
 * pure classification/planning decisions. ffprobe sniffing wins over
 * the file extension; the server pipeline still makes the final
 * direct/remux/audio-transcode/transcode codec decision. No DOM, no
 * filesystem: unit-tested, shared by server procedures and the
 * Containers sidebar section.
 */
import { entry } from './video-containers-entry';
export type ContainerKind =
  | 'av'
  | 'audio-only'
  | 'animated-image'
  | 'image-sequence'
  | 'playlist'
  | 'adaptive'
  | 'archive'
  | 'disc'
  | 'status';
export type ContainerStatus = 'playable' | 'partial' | 'status-only';
export interface ContainerEntry {
  id: string;
  label: string;
  extensions: string[];
  /** ffprobe `format_name` tokens that identify this family. */
  probeFormats: string[];
  kind: ContainerKind;
  status: ContainerStatus;
  note: string;
}
export const VIDEO_CONTAINERS: ContainerEntry[] = [
  entry(
    'iso-bmff',
    'MP4 / M4V / MOV (ISO BMFF)',
    ['mp4', 'm4v', 'mov', 'qt'],
    ['mov', 'mp4', 'm4a', 'mj2'],
    'av',
    'playable',
    'Fragmented MP4 and faststart play direct; moov-at-end remuxes to faststart HLS.',
  ),
  entry(
    'matroska',
    'Matroska MKV / MKA / MKS',
    ['mkv', 'mka', 'mks', 'mk3d'],
    ['matroska'],
    'av',
    'playable',
    'Multiple audio/subtitle tracks, chapters and attachments; remux or transcode server-side.',
  ),
  entry(
    'webm',
    'WebM',
    ['webm'],
    ['webm'],
    'av',
    'playable',
    'VP8/VP9/AV1 + Opus/Vorbis; direct when the client decodes the codecs.',
  ),
  entry(
    'avi',
    'AVI',
    ['avi'],
    ['avi'],
    'av',
    'playable',
    'Legacy codecs transcode server-side; a broken index is rebuilt during remux.',
  ),
  entry(
    'mpeg-ts',
    'MPEG-TS / M2TS / MTS',
    ['ts', 'm2ts', 'mts', 'm2t'],
    ['mpegts'],
    'av',
    'playable',
    'Broadcast transport streams remux/transcode; timestamp discontinuities recover via genpts.',
  ),
  entry(
    'mpeg-ps',
    'MPEG-PS / VOB / MPG',
    ['mpg', 'mpeg', 'vob', 'ps', 'm2v'],
    ['mpeg', 'mpegvideo'],
    'av',
    'playable',
    'MPEG-1/2 program streams and DVD VOBs remux/transcode server-side.',
  ),
  entry(
    'flv',
    'FLV / F4V',
    ['flv', 'f4v'],
    ['flv'],
    'av',
    'playable',
    'Flash Video transcodes server-side; Sorenson/Screen Video codecs state their status (§3).',
  ),
  entry(
    'swf',
    'SWF (Flash movie)',
    ['swf'],
    ['swf'],
    'status',
    'status-only',
    'SWF is a vector/animation program, not a media container: export it to MP4/WebM first.',
  ),
  entry(
    'asf',
    'WMV / ASF / WTV / DVR-MS',
    ['wmv', 'asf', 'wtv', 'dvr-ms'],
    ['asf', 'wtv'],
    'av',
    'playable',
    'Windows Media and Windows TV recordings transcode server-side.',
  ),
  entry(
    'ogg',
    'Ogg / OGV / OGX / OGM',
    ['ogg', 'ogv', 'ogx', 'ogm'],
    ['ogg'],
    'av',
    'playable',
    'Theora/Vorbis/Opus/FLAC-in-Ogg remux or transcode server-side.',
  ),
  entry(
    'realmedia',
    'RealMedia RM / RMVB',
    ['rm', 'rmvb', 'ra'],
    ['rm'],
    'av',
    'playable',
    'RealVideo/RealAudio decode through the server ffmpeg pipeline where codecs exist.',
  ),
  entry(
    'broadcast',
    '3GP / GXF / MXF / DV',
    ['3gp', '3g2', 'gxf', 'mxf', 'dv'],
    ['3gp', '3g2', 'gxf', 'mxf', 'dv'],
    'av',
    'playable',
    'Mobile and broadcast containers (incl. DV tape captures) remux/transcode server-side.',
  ),
  entry(
    'raw',
    'Raw elementary streams',
    ['h264', '264', 'hevc', 'h265', '265', 'av1', 'obu'],
    ['h264', 'hevc', 'av1'],
    'av',
    'playable',
    'Headerless H.264/H.265/AV1 needs an assumed frame rate; timestamps are synthesised.',
  ),
  entry(
    'animated-image',
    'Animated GIF / WebP / APNG',
    ['gif', 'webp', 'apng'],
    ['gif', 'webp_pipe', 'apng'],
    'animated-image',
    'playable',
    'Plays as looping video with frame stepping through the transport.',
  ),
  entry(
    'image-sequence',
    'Image sequences',
    ['png', 'jpg', 'jpeg', 'tiff', 'tif', 'bmp'],
    ['image2', 'png_pipe', 'jpeg_pipe', 'tiff_pipe', 'bmp_pipe'],
    'image-sequence',
    'partial',
    'Numbered PNG/JPEG/TIFF frames plan at a chosen fps; session wiring is pending.',
  ),
  entry(
    'audio',
    'Audio-only files',
    ['mp3', 'flac', 'wav', 'm4a', 'aac', 'opus', 'alac', 'aif', 'aiff'],
    ['mp3', 'flac', 'wav', 'aac', 'aiff'],
    'audio-only',
    'playable',
    'Plays in the Video panel with visualisation/cover art (§12).',
  ),
  entry(
    'playlist',
    'Playlist containers',
    ['m3u', 'pls', 'xspf', 'asx', 'wpl', 'cue'],
    [],
    'playlist',
    'playable',
    'M3U, PLS, XSPF, ASX, WPL and cue sheets resolve into the play queue.',
  ),
  entry(
    'hls',
    'HLS',
    ['m3u8'],
    ['hls'],
    'adaptive',
    'playable',
    'Master + variant playlists, live and VOD, AES-128, fMP4/CMAF segments via Shaka.',
  ),
  entry(
    'dash',
    'DASH',
    ['mpd'],
    ['dash'],
    'adaptive',
    'playable',
    'MPD live and VOD with segment templates/timelines via Shaka.',
  ),
  entry(
    'smooth-streaming',
    'Smooth Streaming / MSS',
    ['ism', 'ismv', 'isma', 'ismc'],
    [],
    'status',
    'status-only',
    'Microsoft Smooth Streaming is not played directly: use the HLS/DASH rendition of the source.',
  ),
  entry(
    'torrent',
    'Torrent / magnet',
    ['torrent'],
    [],
    'status',
    'status-only',
    'Torrent/magnet streaming is not built in: download the media, then open the file or URL.',
  ),
  entry(
    'archive',
    'Archives (zip / rar / 7z)',
    ['zip', 'rar', '7z'],
    ['zip'],
    'archive',
    'partial',
    'Archives classify and list media entries; stream-from-archive playback is pending.',
  ),
  entry(
    'iso',
    'ISO disc images',
    ['iso', 'img'],
    ['iso9660'],
    'disc',
    'playable',
    'DVD/Blu-ray structure opens through the disc pipeline (§22).',
  ),
];
export const byExtension = new Map<string, ContainerEntry>();
for (const container of VIDEO_CONTAINERS)
  for (const extension of container.extensions) byExtension.set(extension, container);
export interface ContainerClassification {
  entry: ContainerEntry | null;
  extension: string;
  matchedBy: 'probe' | 'extension' | 'scheme' | 'unknown';
  /** True when ffprobe sniffing overruled a different extension family. */
  sniffWins: boolean;
  note: string;
}
export type ContainerAction =
  | 'direct'
  | 'remux'
  | 'transcode'
  | 'audio-only'
  | 'playlist'
  | 'adaptive'
  | 'extract'
  | 'disc'
  | 'status'
  | 'probe';
export interface ContainerPlan {
  entryId: string | null;
  label: string;
  kind: ContainerKind | 'unknown';
  status: ContainerStatus | 'unknown';
  action: ContainerAction;
  reason: string;
  repairs: string[];
  warnings: string[];
}
/* Image sequences ------------------------------------------------------- */

export interface ImageSequencePlan {
  ok: boolean;
  pattern: string | null;
  startNumber: number | null;
  frameCount: number;
  gaps: number[];
  duplicates: number[];
  fps: number;
  durationSec: number;
  error: string | null;
}
export const SEQUENCE_NAME = /^(.*?)(\d+)(\.[a-z0-9]+)$/i;
