import {
  AUDIO_FORMATS,
  type MediaClassification,
  VIDEO_FORMATS,
} from '@dockflow/plugin-slide/functions/slide-media';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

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
