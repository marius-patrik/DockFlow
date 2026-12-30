import type { MusicDeviceKind } from '@dockflow/plugin-music/functions/music-devices';

/** Classify a client from its user agent + platform hints. */
export function detectDeviceKind(userAgent: string, platform = ''): MusicDeviceKind {
  const ua = `${userAgent} ${platform}`;
  if (/smarttv|smart-tv|hbbtv|appletv|android tv|googletv|fire ?tv|roku/i.test(ua)) return 'tv';
  if (/ipad|tablet|kindle|silk/i.test(ua)) return 'tablet';
  if (/iphone|ipod|android.*mobile|windows phone|mobile/i.test(ua)) return 'phone';
  if (/electron|tauri/i.test(ua)) return 'desktop';
  if (/mozilla|chrome|safari|firefox|edge/i.test(ua)) return 'browser';
  return 'unknown';
}
