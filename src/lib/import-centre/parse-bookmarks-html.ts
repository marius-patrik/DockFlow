/**
 * Browser bookmarks export (Netscape HTML, Chrome/Firefox/Safari)
 * import (UX §1): previewable list with folders, duplicates removed,
 * non-http(s) entries reported as skipped.
 */
export interface BookmarkImportPreview {
  bookmarks: { title: string; url: string; folder: string }[];
  skipped: number;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export function parseBookmarksHtml(html: string): BookmarkImportPreview {
  const bookmarks: BookmarkImportPreview['bookmarks'] = [];
  const seen = new Set<string>();
  let skipped = 0;
  let folder = '';
  const token =
    /<H3[^>]*>([^<]*)<\/H3>|<A\s+[^>]*HREF="([^"]*)"[^>]*>([^<]*)<\/A>/gi;
  for (const match of html.matchAll(token)) {
    if (match[1] !== undefined) {
      folder = decodeEntities(match[1].trim());
      continue;
    }
    const url = decodeEntities(match[2] ?? '').trim();
    const title = decodeEntities(match[3] ?? '').trim() || url;
    if (!/^https?:\/\//i.test(url) || seen.has(url)) {
      skipped++;
      continue;
    }
    seen.add(url);
    bookmarks.push({ title, url, folder });
  }
  if (bookmarks.length === 0 && skipped === 0)
    throw new Error('No bookmarks found — expected a browser bookmarks HTML export');
  return { bookmarks, skipped };
}
