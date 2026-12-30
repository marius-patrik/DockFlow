import { stripCredentials } from './strip-credentials';
import type { BookmarkLike } from './video-playlist';

export function parseBookmarks(text: string): BookmarkLike[] {
  const parsed = JSON.parse(text) as { bookmarks?: unknown };
  const list = Array.isArray(parsed) ? parsed : parsed.bookmarks;
  if (!Array.isArray(list)) throw new Error('Not a Dockflow bookmarks file');
  const out: BookmarkLike[] = [];
  for (const entry of list.slice(0, 5000)) {
    const record = entry as Record<string, unknown>;
    const path = typeof record.path === 'string' ? stripCredentials(record.path.trim()) : '';
    const positionSec = Number(record.positionSec);
    if (!path || !Number.isFinite(positionSec) || positionSec < 0) continue;
    out.push({
      path,
      positionSec: Math.round(positionSec),
      name: typeof record.name === 'string' ? record.name.slice(0, 256) : '',
    });
  }
  return out;
}
