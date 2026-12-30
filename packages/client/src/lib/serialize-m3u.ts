export function serializeM3u(
  items: Array<{ path: string; title: string; durationSec: number | null }>,
): string {
  const lines = ['#EXTM3U'];
  for (const item of items) {
    lines.push(
      `#EXTINF:${item.durationSec === null ? -1 : Math.round(item.durationSec)},${item.title}`,
    );
    lines.push(item.path);
  }
  return `${lines.join('\n')}\n`;
}
