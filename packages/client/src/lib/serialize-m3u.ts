import { stripCredentials } from './strip-credentials';

/**
 * M3U export. Stream credentials never leave in a shared playlist,
 * and a title cannot inject an extra entry via a newline.
 */
export function serializeM3u(
  items: Array<{ path: string; title: string; durationSec: number | null }>,
): string {
  const lines = ['#EXTM3U'];
  for (const item of items) {
    lines.push(
      `#EXTINF:${item.durationSec === null ? -1 : Math.round(item.durationSec)},${item.title.replace(/[\r\n]+/g, ' ')}`,
    );
    lines.push(stripCredentials(item.path.replace(/[\r\n]+/g, ' ')));
  }
  return `${lines.join('\n')}\n`;
}
