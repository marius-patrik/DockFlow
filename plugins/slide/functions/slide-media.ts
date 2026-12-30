import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { makeSlideShape, type SlideDeck, type SlideShape } from './slide-model';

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

export function classifyMediaSource(raw: string): MediaClassification {
  const src = raw.trim();
  if (!src) return { kind: 'unknown', embedUrl: '', playable: false, reason: 'Empty source.' };
  if (/^(javascript|data:text\/html|vbscript):/i.test(src)) {
    return { kind: 'unsafe', embedUrl: '', playable: false, reason: 'Unsafe scheme refused.' };
  }
  if (src.startsWith('data:video/')) {
    return { kind: 'directVideo', embedUrl: src, playable: true, reason: 'Embedded video.' };
  }
  if (src.startsWith('data:audio/')) {
    return { kind: 'directAudio', embedUrl: src, playable: true, reason: 'Embedded audio.' };
  }
  if (src.startsWith('data:image/gif')) {
    return { kind: 'gif', embedUrl: src, playable: true, reason: 'Animated GIF.' };
  }
  let url: URL;
  try {
    url = new URL(src);
  } catch (error) {
    ignoreCaughtError(
      'classify media source',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return { kind: 'unknown', embedUrl: '', playable: false, reason: 'Not a valid URL.' };
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    return { kind: 'unsafe', embedUrl: '', playable: false, reason: 'Only http(s) media URLs.' };
  }
  const host = url.hostname.replace(/^www\./, '');
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
    const id =
      host === 'youtu.be'
        ? url.pathname.slice(1)
        : url.searchParams.get('v') || url.pathname.split('/').filter(Boolean).pop() || '';
    if (!/^[\w-]{6,20}$/.test(id)) {
      return { kind: 'youtube', embedUrl: '', playable: false, reason: 'No video id found.' };
    }
    return {
      kind: 'youtube',
      embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
      playable: true,
      reason: 'YouTube embed.',
    };
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = url.pathname.split('/').filter(Boolean).pop() || '';
    if (!/^\d+$/.test(id)) {
      return { kind: 'vimeo', embedUrl: '', playable: false, reason: 'No video id found.' };
    }
    return {
      kind: 'vimeo',
      embedUrl: `https://player.vimeo.com/video/${id}`,
      playable: true,
      reason: 'Vimeo embed.',
    };
  }
  const ext = url.pathname.split('.').pop()?.toLowerCase() || '';
  const video = VIDEO_FORMATS.find((f) => f.ext === ext);
  if (video) {
    return {
      kind: ext === 'gif' ? 'gif' : 'directVideo',
      embedUrl: src,
      playable: video.playable,
      reason: video.playable
        ? 'Direct video file.'
        : `.${ext} needs conversion to play in browser.`,
    };
  }
  const audio = AUDIO_FORMATS.find((f) => f.ext === ext);
  if (audio) {
    return {
      kind: 'directAudio',
      embedUrl: src,
      playable: audio.playable,
      reason: audio.playable
        ? 'Direct audio file.'
        : `.${ext} needs conversion to play in browser.`,
    };
  }
  if (ext === 'svg') return { kind: 'svg', embedUrl: src, playable: true, reason: 'SVG image.' };
  return { kind: 'unknown', embedUrl: '', playable: false, reason: 'Unrecognised media URL.' };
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

export function searchStockVideos(query: string): { category: string; status: string }[] {
  const q = fold(query.trim());
  return STOCK_VIDEO_CATEGORIES.filter((c) => !q || fold(c).includes(q)).map((category) => ({
    category,
    status: 'Stock provider not connected — insert from device or online URL.',
  }));
}

export function mediaCatalogue() {
  return {
    videoFormats: VIDEO_FORMATS,
    audioFormats: AUDIO_FORMATS,
    stockCategories: STOCK_VIDEO_CATEGORIES,
    startModes: ['onClick', 'automatically', 'inClickSequence'],
    cameoShapes: ['rect', 'rounded', 'oval', 'circle'],
    cameoEffects: ['none', 'blurBackground', 'softEdges', 'grayscale'],
  };
}

export interface TrimResult {
  trimStartSec: number;
  trimEndSec: number;
  effectiveDurationSec: number;
  fadeInSec: number;
  fadeOutSec: number;
  valid: boolean;
  reason: string;
}

export function validateTrim(shape: SlideShape): TrimResult {
  const duration = Math.max(0, shape.mediaDurationSec);
  const start = Math.max(0, shape.mediaTrimStartSec);
  const end = shape.mediaTrimEndSec > 0 ? shape.mediaTrimEndSec : duration;
  const valid = duration === 0 || (start < duration && end > start && end <= duration + 0.001);
  const effective = Math.max(0, (duration ? Math.min(end, duration) : end) - start);
  return {
    trimStartSec: start,
    trimEndSec: shape.mediaTrimEndSec,
    effectiveDurationSec: Math.round(effective * 100) / 100,
    fadeInSec: Math.min(shape.mediaFadeInSec, effective || shape.mediaFadeInSec),
    fadeOutSec: Math.min(shape.mediaFadeOutSec, effective || shape.mediaFadeOutSec),
    valid,
    reason: valid ? 'Trim within media duration.' : 'Trim start/end outside media duration.',
  };
}

export function playbackPlan(shape: SlideShape) {
  const trim = validateTrim(shape);
  return {
    start: shape.mediaStart,
    autoplay: shape.mediaStart === 'automatically',
    inClickSequence: shape.mediaStart === 'inClickSequence',
    loop: shape.mediaLoop,
    rewindAfterPlaying: shape.mediaRewind,
    hideWhenNotPlaying: shape.mediaHideWhenNotPlaying,
    playAcrossSlides: shape.mediaPlayAcrossSlides,
    volume: shape.mediaMuted ? 0 : shape.mediaVolume,
    muted: shape.mediaMuted,
    ...trim,
  };
}

export interface CaptionCue {
  startSec: number;
  endSec: number;
  text: string;
}

function parseVttTime(raw: string): number {
  const parts = raw.trim().replace(',', '.').split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

export function parseWebVtt(vtt: string): CaptionCue[] {
  const cues: CaptionCue[] = [];
  const blocks = vtt.replace(/\r\n/g, '\n').split(/\n\n+/);
  for (const block of blocks) {
    const lines = block.split('\n').filter((l) => l.trim());
    const timing = lines.find((l) => l.includes('-->'));
    if (!timing) continue;
    const [start = '', end = ''] = timing.split('-->').map((s) => s.trim().split(' ')[0]);
    const text = lines
      .slice(lines.indexOf(timing) + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (text) cues.push({ startSec: parseVttTime(start), endSec: parseVttTime(end), text });
  }
  return cues.sort((a, b) => a.startSec - b.startSec);
}

export function captionAt(cues: CaptionCue[], atSec: number): CaptionCue | null {
  return cues.find((c) => atSec >= c.startSec && atSec < c.endSec) ?? null;
}

export function mediaSizeEstimate(shape: SlideShape): number {
  const src = shape.mediaSource;
  if (src.startsWith('data:')) {
    const b64 = src.slice(src.indexOf(',') + 1);
    return Math.floor((b64.length * 3) / 4);
  }
  return 0;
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

export function mediaInventory(deck: SlideDeck): {
  items: MediaInventoryItem[];
  totalEmbeddedBytes: number;
  linkedCount: number;
} {
  const items: MediaInventoryItem[] = [];
  deck.slides.forEach((slide, slideIndex) => {
    for (const shape of slide.shapes) {
      if (!['video', 'audio', 'cameo'].includes(shape.kind)) continue;
      items.push({
        slideIndex,
        shapeId: shape.id,
        kind: shape.kind,
        mediaKind: shape.mediaKind,
        name: shape.name || shape.kind,
        bytes: mediaSizeEstimate(shape),
        linked: shape.mediaKind === 'linked' || shape.mediaKind === 'online',
        hasCaptions: Boolean(shape.mediaCaptionsVtt.trim()),
        altText: shape.altText,
      });
    }
  });
  return {
    items,
    totalEmbeddedBytes: items.reduce((a, i) => a + i.bytes, 0),
    linkedCount: items.filter((i) => i.linked).length,
  };
}

/** Break link: drop the source, keep poster/placeholder + settings. */
export function breakMediaLink(shape: SlideShape): SlideShape {
  return { ...shape, mediaSource: '', mediaKind: 'embedded' };
}

export function makeMediaShape(
  mode: 'video' | 'audio' | 'cameo' | 'gif',
  source: string,
  deck: SlideDeck,
  name = '',
): SlideShape {
  const cls = source ? classifyMediaSource(source) : null;
  const kind = mode === 'gif' ? 'image' : mode;
  return makeSlideShape({
    kind,
    name:
      name ||
      (mode === 'cameo' ? 'Cameo' : mode === 'gif' ? 'GIF' : mode === 'audio' ? 'Audio' : 'Video'),
    x: deck.widthIn / 2 - 3,
    y: deck.heightIn / 2 - (mode === 'audio' ? 0.5 : 1.7),
    w: 6,
    h: mode === 'audio' ? 1 : 3.4,
    text: mode === 'cameo' ? 'Camera' : '',
    imageDataUrl: mode === 'gif' && source.startsWith('data:') ? source : undefined,
    mediaSource: mode === 'gif' ? '' : cls?.embedUrl || source,
    mediaKind: mode === 'cameo' ? 'cameo' : source.startsWith('data:') ? 'embedded' : 'online',
    altText: '',
  });
}

/** Convert basic SVG elements to slide shapes (rect/circle/ellipse/line/text). */
export function svgToShapes(svg: string, deck: SlideDeck): SlideShape[] {
  const shapes: SlideShape[] = [];
  const num = (attrs: string, key: string, fallback: number) => {
    const m = attrs.match(new RegExp(`${key}\\s*=\\s*"([\\d.]+)"`));
    return m ? Number(m[1]) : fallback;
  };
  const fill = (attrs: string) => attrs.match(/fill\s*=\s*"([^"]+)"/)?.[1] || '#2563eb';
  const scale = Math.min(deck.widthIn, deck.heightIn) / 400;
  for (const m of svg.matchAll(/<(rect|circle|ellipse|line)\b([^>]*)\/?>/g)) {
    const [, tag, attrs = ''] = m;
    if (tag === 'rect') {
      shapes.push(
        makeSlideShape({
          kind: 'rect',
          x: num(attrs, 'x', 0) * scale + 1,
          y: num(attrs, 'y', 0) * scale + 1,
          w: Math.max(0.1, num(attrs, 'width', 100) * scale),
          h: Math.max(0.1, num(attrs, 'height', 60) * scale),
          fill: fill(attrs),
        }),
      );
    } else if (tag === 'circle' || tag === 'ellipse') {
      const rx = num(attrs, tag === 'circle' ? 'r' : 'rx', 40) * scale;
      const ry = num(attrs, tag === 'circle' ? 'r' : 'ry', 40) * scale;
      shapes.push(
        makeSlideShape({
          kind: 'ellipse',
          x: num(attrs, 'cx', 100) * scale + 1 - rx,
          y: num(attrs, 'cy', 100) * scale + 1 - ry,
          w: Math.max(0.1, rx * 2),
          h: Math.max(0.1, ry * 2),
          fill: fill(attrs),
        }),
      );
    } else {
      shapes.push(
        makeSlideShape({
          kind: 'line',
          x: num(attrs, 'x1', 0) * scale + 1,
          y: num(attrs, 'y1', 0) * scale + 1,
          w: Math.max(0.1, Math.abs(num(attrs, 'x2', 100) - num(attrs, 'x1', 0)) * scale),
          h: 0.05,
          lineColor: attrs.match(/stroke\s*=\s*"([^"]+)"/)?.[1] || '#111111',
        }),
      );
    }
    if (shapes.length >= 200) break;
  }
  for (const m of svg.matchAll(/<text\b([^>]*)>([^<]+)<\/text>/g)) {
    shapes.push(
      makeSlideShape({
        kind: 'text',
        x: num(m[1] ?? '', 'x', 0) * scale + 1,
        y: num(m[1] ?? '', 'y', 0) * scale + 1,
        w: 3,
        h: 0.5,
        text: (m[2] ?? '').trim(),
        fill: 'transparent',
        color: fill(m[1] ?? ''),
      }),
    );
    if (shapes.length >= 200) break;
  }
  return shapes;
}
