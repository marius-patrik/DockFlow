import type { TiptapNode } from '@dockflow/lib/document-types';
import { isHiddenBookmark } from './is-hidden-bookmark';
import type { BookmarkEntry } from './links';
import { walk } from './links-walk';

export function collectBookmarks(doc: TiptapNode): BookmarkEntry[] {
  const out: BookmarkEntry[] = [];
  walk(doc, { order: 0 }, (node, order) => {
    if (node.type !== 'bookmark') return;
    const name = String(node.attrs?.name ?? '').trim();
    if (name) out.push({ name, hidden: isHiddenBookmark(name), order });
  });
  return out;
}
