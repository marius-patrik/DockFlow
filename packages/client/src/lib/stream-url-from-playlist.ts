import { normalizeRadioUrl } from './normalize-radio-url';

/** First stream URL out of a PLS or M3U playlist body. */
export function streamUrlFromPlaylist(body: string): string | null {
  for (const line of body.split(/\r?\n/)) {
    const trimmed = line.trim();
    const pls = /^File\d+\s*=\s*(\S+)$/i.exec(trimmed);
    if (pls) {
      const url = normalizeRadioUrl(pls[1] as string);
      if (url) return url;
    }
    if (trimmed && !trimmed.startsWith('#') && !trimmed.includes('=')) {
      const url = normalizeRadioUrl(trimmed);
      if (url) return url;
    }
  }
  return null;
}
