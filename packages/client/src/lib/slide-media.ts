/** Slide §3.6 Media engine (slice 14): pure classification, trim/fade,
 * playback plan, WebVTT captions, inventory, SVG conversion. */

export const VIDEO_FORMATS = [
  { ext: 'mp4', mime: 'video/mp4', playable: true },
  { ext: 'webm', mime: 'video/webm', playable: true },
  { ext: 'mov', mime: 'video/quicktime', playable: true },
  { ext: 'm4v', mime: 'video/x-m4v', playable: true },
  { ext: 'wmv', mime: 'video/x-ms-wmv', playable: false },
  { ext: 'avi', mime: 'video/x-msvideo', playable: false },
  { ext: 'mkv', mime: 'video/x-matroska', playable: false },
  { ext: 'gif', mime: 'image/gif', playable: true },
];

export const AUDIO_FORMATS = [
  { ext: 'mp3', mime: 'audio/mpeg', playable: true },
  { ext: 'wav', mime: 'audio/wav', playable: true },
  { ext: 'm4a', mime: 'audio/mp4', playable: true },
  { ext: 'ogg', mime: 'audio/ogg', playable: true },
  { ext: 'flac', mime: 'audio/flac', playable: true },
  { ext: 'wma', mime: 'audio/x-ms-wma', playable: false },
];

export interface MediaClassification {
  kind: 'youtube' | 'vimeo' | 'directVideo' | 'directAudio' | 'gif' | 'svg' | 'unsafe' | 'unknown';
  embedUrl: string;
  playable: boolean;
  reason: string;
}

export const STOCK_VIDEO_CATEGORIES = [
  'Abstract',
  'Animals',
  'Backgrounds',
  'Business',
  'Nature',
  'People',
  'Science',
  'Technology',
  'Travel',
];

export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface TrimResult {
  trimStartSec: number;
  trimEndSec: number;
  effectiveDurationSec: number;
  fadeInSec: number;
  fadeOutSec: number;
  valid: boolean;
  reason: string;
}

export interface CaptionCue {
  startSec: number;
  endSec: number;
  text: string;
}

export interface MediaInventoryItem {
  slideIndex: number;
  shapeId: string;
  kind: string;
  mediaKind: string;
  name: string;
  bytes: number;
  linked: boolean;
  hasCaptions: boolean;
  altText: string;
}
