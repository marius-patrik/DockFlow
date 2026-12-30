import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import type { PageUrlInfo } from './video-streaming';

export function classifyPageUrl(raw: string): PageUrlInfo | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch (error) {
    ignoreCaughtError(
      'classify page url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www\.|m\.)/, '');
  if (host === 'youtube.com' || host === 'youtu.be' || host === 'youtube-nocookie.com') {
    const id =
      url.searchParams.get('v') ??
      (host === 'youtu.be'
        ? url.pathname.slice(1)
        : url.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]+)/)?.[1]) ??
      null;
    return {
      site: 'youtube',
      videoId: id,
      extractor: 'yt-dlp',
      note: 'YouTube page URL: formats extracted server-side with yt-dlp; no DRM circumvention, rights are yours to check.',
    };
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    return {
      site: 'vimeo',
      videoId: url.pathname.match(/(\d+)/)?.[1] ?? null,
      extractor: 'yt-dlp',
      note: 'Vimeo page URL: formats extracted server-side with yt-dlp.',
    };
  }
  if (host === 'twitch.tv') {
    return {
      site: 'twitch',
      videoId: url.pathname.match(/videos\/(\d+)/)?.[1] ?? (url.pathname.slice(1) || null),
      extractor: 'yt-dlp',
      note: 'Twitch page URL: VOD/live formats extracted server-side with yt-dlp.',
    };
  }
  if (host === 'dailymotion.com' || host === 'dai.ly') {
    return {
      site: 'dailymotion',
      videoId: url.pathname.match(/video\/([\w]+)/)?.[1] ?? null,
      extractor: 'yt-dlp',
      note: 'Dailymotion page URL: formats extracted server-side with yt-dlp.',
    };
  }
  return null;
}
