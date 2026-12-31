import { stripCredentials } from './strip-credentials';
import type { M3uEntry } from './video-library';

export function parseM3u(text: string): M3uEntry[] {
  const entries: M3uEntry[] = [];
  let pending: { title: string | null; durationSec: number | null } = {
    title: null,
    durationSec: null,
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      const rest = line.slice(8);
      const comma = rest.indexOf(',');
      const dur = Number(comma >= 0 ? rest.slice(0, comma) : rest);
      pending = {
        durationSec: Number.isFinite(dur) && dur >= 0 ? dur : null,
        title: comma >= 0 ? rest.slice(comma + 1).trim() || null : null,
      };
    } else if (!line.startsWith('#')) {
      entries.push({ path: stripCredentials(line), ...pending });
      pending = { title: null, durationSec: null };
    }
  }
  return entries;
}
