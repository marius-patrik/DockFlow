import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
/**
 * Browser bookmark export → importable entries (UX §1 import,
 * contract .agents/requirements/import-migrate.md). Accepts the
 * Netscape bookmark HTML every browser exports (Chrome, Firefox,
 * Safari, Edge) and Chrome's raw `Bookmarks` JSON. Only http(s) URLs
 * import; duplicates within the file collapse to the first entry.
 */

export interface ImportedBookmark {
  url: string;
  title: string;
  /** Folder path joined with `/`, '' at the root. */
  folder: string;
}

const MAX_BOOKMARKS = 5000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)));
}

function cleanTitle(raw: string, url: string): string {
  const title = decodeEntities(raw.replace(/<[^>]*>/g, '')).trim();
  return (title || url).slice(0, 512);
}

function accept(
  out: ImportedBookmark[],
  seen: Set<string>,
  url: string,
  title: string,
  folder: string,
): void {
  if (out.length >= MAX_BOOKMARKS) return;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch (error) {
    ignoreCaughtError(
      'parse bookmark url',
      error,
      'a non-URL bookmark entry is skipped during import',
    );
    return;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
  if (seen.has(parsed.href)) return;
  seen.add(parsed.href);
  out.push({
    url: parsed.href,
    title: cleanTitle(title, parsed.href),
    folder: folder.slice(0, 256),
  });
}

/** Netscape HTML: nested <DL> under <H3> folder headings. */
function parseNetscape(text: string): ImportedBookmark[] {
  const out: ImportedBookmark[] = [];
  const seen = new Set<string>();
  const folders: string[] = [];
  // Tokenise the three constructs that carry structure; everything
  // else (DT/DD/attributes like ADD_DATE, ICON data URIs) is noise.
  const token = /<H3[^>]*>([\s\S]*?)<\/H3>|<A\s[^>]*HREF="([^"]*)"[^>]*>([\s\S]*?)<\/A>|<\/DL>/gi;
  let pendingFolder: string | null = null;
  for (const match of text.matchAll(token)) {
    if (match[1] !== undefined) {
      pendingFolder = cleanTitle(match[1], '');
    } else if (match[2] !== undefined) {
      if (pendingFolder !== null) {
        folders.push(pendingFolder);
        pendingFolder = null;
      }
      accept(out, seen, decodeEntities(match[2]), match[3] ?? '', folders.join('/'));
    } else {
      // </DL> closes the innermost folder (or a pending empty one).
      if (pendingFolder !== null) pendingFolder = null;
      else folders.pop();
    }
  }
  return out;
}

/** Chrome `Bookmarks` JSON: roots → nested folder/url nodes. */
function parseChromeJson(doc: Record<string, unknown>): ImportedBookmark[] {
  const out: ImportedBookmark[] = [];
  const seen = new Set<string>();
  const walk = (node: unknown, folder: string): void => {
    if (!isRecord(node)) return;
    if (node.type === 'url' && typeof node.url === 'string') {
      accept(out, seen, node.url, typeof node.name === 'string' ? node.name : '', folder);
      return;
    }
    const name = typeof node.name === 'string' ? node.name.trim() : '';
    const nextFolder =
      node.type === 'folder' && name ? (folder ? `${folder}/${name}` : name) : folder;
    if (Array.isArray(node.children)) {
      for (const child of node.children) walk(child, nextFolder);
    }
  };
  const roots = isRecord(doc.roots) ? doc.roots : doc;
  for (const root of Object.values(roots)) walk(root, '');
  return out;
}

export function parseBrowserBookmarks(text: string): ImportedBookmark[] {
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) {
    try {
      const doc: unknown = JSON.parse(trimmed);
      if (isRecord(doc)) return parseChromeJson(doc);
    } catch (error) {
      ignoreCaughtError(
        'parse browser bookmarks',
        error,
        'a non-JSON bookmarks file imports as no bookmarks',
      );
      return [];
    }
    return [];
  }
  return parseNetscape(text);
}
