import type { TiptapNode } from '@dockflow/lib/document-types';

/**
 * Insert > Links engine (Word parity §3): hyperlink normalisation,
 * bookmark naming, and cross-reference target extraction over the
 * Tiptap JSON document. Pure — shared by the editor Links bar and
 * the server `document.insert.*` procedures (auto-MCP).
 * Contract: .agents/requirements/document-links.md.
 */

export const HYPERLINK_KINDS = ['web', 'email', 'file', 'place'] as const;
export type HyperlinkKind = (typeof HYPERLINK_KINDS)[number];

export const TARGET_FRAMES = ['_self', '_blank', '_parent', '_top'] as const;

export interface HyperlinkInput {
  kind?: HyperlinkKind | undefined;
  address: string;
  displayText?: string | undefined;
  tooltip?: string | undefined;
  targetFrame?: string | undefined;
  subject?: string | undefined;
}

export interface NormalizedHyperlink {
  ok: boolean;
  kind: HyperlinkKind;
  href: string;
  displayText: string;
  tooltip: string | null;
  target: string | null;
  error: string | null;
}

export const SAFE_SCHEMES = ['http:', 'https:', 'ftp:', 'mailto:', 'file:'];
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isSafeHref(href: string): boolean {
  const trimmed = href.trim();
  if (trimmed.startsWith('#')) return true;
  const scheme = /^([a-z][a-z0-9+.-]*:)/i.exec(trimmed)?.[1]?.toLowerCase();
  if (!scheme) return true; // relative path
  return SAFE_SCHEMES.includes(scheme);
}

export function classifyHref(href: string): HyperlinkKind {
  const trimmed = href.trim();
  if (trimmed.startsWith('#')) return 'place';
  if (/^mailto:/i.test(trimmed)) return 'email';
  if (/^file:/i.test(trimmed)) return 'file';
  if (/^[a-z]:[\\/]/i.test(trimmed) || trimmed.startsWith('\\\\')) return 'file';
  if (EMAIL_PATTERN.test(trimmed)) return 'email';
  return 'web';
}

function normalizeTargetFrame(raw: string | undefined): string | null {
  const value = (raw ?? '').trim();
  if (!value || value === '_self') return null;
  if ((TARGET_FRAMES as readonly string[]).includes(value)) return value;
  // Named frame: keep word characters only, capped.
  const named = value.replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 64);
  return named || null;
}

function encodePathSegments(path: string): string {
  return path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function normalizeFileHref(address: string): string | null {
  const value = address.trim();
  if (!value) return null;
  if (/^file:/i.test(value)) {
    try {
      return new URL(value).href;
    } catch {
      // Malformed file: URL typed by the user: not a link.
      return null;
    }
  }
  // Windows drive path: C:\Users\… or C:/Users/…
  const windows = /^([a-z]):[\\/](.*)$/i.exec(value);
  if (windows) {
    const rest = encodePathSegments(windows[2]?.replace(/\\/g, '/'));
    return `file:///${windows[1]?.toUpperCase()}:/${rest}`;
  }
  if (value.startsWith('\\\\')) {
    // UNC \\server\share\file
    const rest = encodePathSegments(value.slice(2).replace(/\\/g, '/'));
    return `file://${rest}`;
  }
  if (value.startsWith('/')) return `file://${encodePathSegments(value)}`;
  // Relative path stays relative (Word relative hyperlink).
  return encodePathSegments(value.replace(/\\/g, '/'));
}

function normalizeWebHref(address: string): string | null {
  let value = address.trim();
  if (!value) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    // Bare domain / www. gains https:// (Word behaviour).
    if (!/^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(value)) return null;
    value = `https://${value}`;
  }
  try {
    const url = new URL(value);
    if (!['http:', 'https:', 'ftp:'].includes(url.protocol)) return null;
    return url.href;
  } catch {
    // Malformed URL typed by the user: not a link.
    return null;
  }
}

/** Normalise an Insert Hyperlink input; the trust boundary for hrefs. */
export function normalizeHyperlink(input: HyperlinkInput): NormalizedHyperlink {
  const address = (input.address ?? '').trim();
  const kind = input.kind ?? classifyHref(address);
  const tooltip = (input.tooltip ?? '').trim().slice(0, 300) || null;
  const target = normalizeTargetFrame(input.targetFrame);
  const fail = (error: string): NormalizedHyperlink => ({
    ok: false,
    kind,
    href: '',
    displayText: (input.displayText ?? '').trim(),
    tooltip,
    target,
    error,
  });
  if (!address) return fail('Enter an address for the hyperlink.');
  if (/^(javascript|data|vbscript):/i.test(address)) {
    return fail('That link type is not allowed in a document.');
  }
  let href: string | null = null;
  let defaultDisplay = address;
  if (kind === 'web') {
    href = normalizeWebHref(address);
    if (!href) return fail('Enter a valid web address, such as https://example.com.');
    defaultDisplay = href;
  } else if (kind === 'email') {
    const email = address
      .replace(/^mailto:/i, '')
      .split('?')[0]
      ?.trim();
    if (!EMAIL_PATTERN.test(email)) return fail('Enter a valid email address.');
    const subject = (input.subject ?? '').trim();
    href = `mailto:${email}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`;
    defaultDisplay = email;
  } else if (kind === 'file') {
    href = normalizeFileHref(address);
    if (!href) return fail('Enter a valid file path.');
  } else {
    const name = address.replace(/^#/, '').trim();
    if (!name || /\s/.test(name)) {
      return fail('Choose a bookmark or heading in this document.');
    }
    href = `#${name}`;
    defaultDisplay = name;
  }
  return {
    ok: true,
    kind,
    href,
    displayText: (input.displayText ?? '').trim() || defaultDisplay,
    tooltip,
    target,
    error: null,
  };
}

/**
 * Auto-hyperlink candidate: a URL or email at the end of typed text
 * (Word autoformats it when the following space/punctuation lands).
 */
export function findAutoLink(
  text: string,
): { from: number; to: number; href: string; kind: HyperlinkKind } | null {
  const match = /(?:^|\s)(\S+)$/.exec(text);
  if (!match) return null;
  const token = match[1]?.replace(/[.,;:!?)\]]+$/, '');
  if (!token) return null;
  const from = text.length - match[1]?.length;
  const isUrl =
    /^(https?:\/\/|ftp:\/\/|www\.)[^\s]+$/i.test(token) ||
    /^[\w-]+(\.[\w-]+)+([/?#]\S*)?$/.test(token);
  if (isUrl && token.includes('.')) {
    const normalized = normalizeHyperlink({ kind: 'web', address: token });
    if (normalized.ok) return { from, to: from + token.length, href: normalized.href, kind: 'web' };
  }
  if (EMAIL_PATTERN.test(token)) {
    return { from, to: from + token.length, href: `mailto:${token}`, kind: 'email' };
  }
  return null;
}

// ---- Bookmarks ----

export const BOOKMARK_NAME_MAX = 40;

export function validateBookmarkName(name: string): { ok: boolean; error: string | null } {
  const value = name.trim();
  if (!value) return { ok: false, error: 'Enter a bookmark name.' };
  if (value.length > BOOKMARK_NAME_MAX) {
    return { ok: false, error: `Bookmark names are at most ${BOOKMARK_NAME_MAX} characters.` };
  }
  if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(value)) {
    return {
      ok: false,
      error:
        'Bookmark names begin with a letter and contain only letters, numbers and underscores.',
    };
  }
  return { ok: true, error: null };
}

export function isHiddenBookmark(name: string): boolean {
  return name.startsWith('_');
}

/** Suggest a valid bookmark name from selected text. */
export function suggestBookmarkName(text: string): string {
  const cleaned = text
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^\p{L}\p{N}_]/gu, '')
    .slice(0, BOOKMARK_NAME_MAX);
  if (!cleaned) return '';
  return /^[\p{L}_]/u.test(cleaned) ? cleaned : `_${cleaned}`.slice(0, BOOKMARK_NAME_MAX);
}

export interface BookmarkEntry {
  name: string;
  hidden: boolean;
  /** Document order of the bookmark node (0-based among all nodes). */
  order: number;
}

export function sortBookmarks(
  bookmarks: BookmarkEntry[],
  by: 'name' | 'location',
): BookmarkEntry[] {
  const sorted = [...bookmarks];
  if (by === 'name') {
    sorted.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }),
    );
  } else {
    sorted.sort((a, b) => a.order - b.order);
  }
  return sorted;
}

// ---- Document extraction ----

export function documentNodeText(node: TiptapNode): string {
  if (node.type === 'text') return node.text ?? '';
  return (node.content ?? []).map(documentNodeText).join('');
}

export function headingSlug(text: string): string {
  const slug = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || 'heading';
}

export interface HeadingEntry {
  level: number;
  text: string;
  slug: string;
  order: number;
}

export interface WalkState {
  order: number;
}

function walk(
  node: TiptapNode,
  state: WalkState,
  visit: (node: TiptapNode, order: number) => void,
) {
  const order = state.order;
  state.order += 1;
  visit(node, order);
  for (const child of node.content ?? []) walk(child, state, visit);
}

export function collectBookmarks(doc: TiptapNode): BookmarkEntry[] {
  const out: BookmarkEntry[] = [];
  walk(doc, { order: 0 }, (node, order) => {
    if (node.type !== 'bookmark') return;
    const name = String(node.attrs?.name ?? '').trim();
    if (name) out.push({ name, hidden: isHiddenBookmark(name), order });
  });
  return out;
}

export function collectHeadings(doc: TiptapNode): HeadingEntry[] {
  const out: HeadingEntry[] = [];
  const seen = new Map<string, number>();
  walk(doc, { order: 0 }, (node, order) => {
    if (node.type !== 'heading') return;
    const text = documentNodeText(node).trim();
    const base = headingSlug(text);
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    out.push({
      level: Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1))),
      text,
      slug: count === 1 ? base : `${base}-${count}`,
      order,
    });
  });
  return out;
}

export interface HyperlinkEntry {
  href: string;
  kind: HyperlinkKind;
  text: string;
  tooltip: string | null;
  target: string | null;
  order: number;
}

export function collectHyperlinks(doc: TiptapNode): HyperlinkEntry[] {
  const out: HyperlinkEntry[] = [];
  walk(doc, { order: 0 }, (node, order) => {
    if (node.type !== 'text') return;
    const link = (node.marks ?? []).find((mark) => mark.type === 'link');
    const href = String(link?.attrs?.href ?? '');
    if (!link || !href) return;
    out.push({
      href,
      kind: classifyHref(href),
      text: node.text ?? '',
      tooltip: typeof link.attrs?.title === 'string' ? link.attrs.title : null,
      target: typeof link.attrs?.target === 'string' ? link.attrs.target : null,
      order,
    });
  });
  return out;
}

// ---- Cross-references ----

export const CROSS_REFERENCE_TYPES = [
  'heading',
  'bookmark',
  'footnote',
  'endnote',
  'equation',
  'figure',
  'table',
  'caption',
  'numbered-item',
] as const;
export type CrossReferenceType = (typeof CROSS_REFERENCE_TYPES)[number];

export interface CrossReferenceTarget {
  /** Anchor id the inserted hyperlink points at (`#id`). */
  id: string;
  type: CrossReferenceType;
  /** Word label, e.g. "Figure 2" or the heading text. */
  label: string;
  text: string;
  number: number | null;
  order: number;
}

export const NUMBERED_LABELS: Partial<Record<CrossReferenceType, string>> = {
  footnote: 'Footnote',
  endnote: 'Endnote',
  equation: 'Equation',
  figure: 'Figure',
  table: 'Table',
};

export function collectCrossReferenceTargets(doc: TiptapNode): CrossReferenceTarget[] {
  const out: CrossReferenceTarget[] = [];
  const counters = new Map<CrossReferenceType, number>();
  const nextNumber = (type: CrossReferenceType) => {
    const value = (counters.get(type) ?? 0) + 1;
    counters.set(type, value);
    return value;
  };
  for (const heading of collectHeadings(doc)) {
    out.push({
      id: heading.slug,
      type: 'heading',
      label: heading.text || heading.slug,
      text: heading.text,
      number: null,
      order: heading.order,
    });
  }
  for (const bookmark of collectBookmarks(doc)) {
    out.push({
      id: bookmark.name,
      type: 'bookmark',
      label: bookmark.name,
      text: bookmark.name,
      number: null,
      order: bookmark.order,
    });
  }
  const visitNumbered = (node: TiptapNode, order: number, type: CrossReferenceType) => {
    const number = nextNumber(type);
    const text =
      type === 'figure'
        ? String(node.attrs?.alt ?? '').trim()
        : documentNodeText(node).trim().slice(0, 120);
    out.push({
      id: `${type}-${number}`,
      type,
      label: `${NUMBERED_LABELS[type]} ${number}`,
      text,
      number,
      order,
    });
  };
  walk(doc, { order: 0 }, (node, order) => {
    if (node.type === 'image') visitNumbered(node, order, 'figure');
    else if (node.type === 'table') visitNumbered(node, order, 'table');
    else if (node.type === 'footnote') visitNumbered(node, order, 'footnote');
    else if (node.type === 'endnote') visitNumbered(node, order, 'endnote');
    else if (node.type === 'equation') visitNumbered(node, order, 'equation');
    else if (node.type === 'orderedList') {
      let itemNumber = Math.max(1, Number(node.attrs?.start ?? 1));
      for (const item of node.content ?? []) {
        if (item.type !== 'listItem') continue;
        const text = documentNodeText(item).trim().slice(0, 120);
        out.push({
          id: `numbered-item-${order}-${itemNumber}`,
          type: 'numbered-item',
          label: `${itemNumber}.`,
          text,
          number: itemNumber,
          order,
        });
        itemNumber += 1;
      }
    }
  });
  return out.sort((a, b) => a.order - b.order);
}

export const CROSS_REFERENCE_MODES = ['full', 'label-number', 'text-only', 'above-below'] as const;
export type CrossReferenceMode = (typeof CROSS_REFERENCE_MODES)[number];

/** Display text for an inserted cross-reference (Word insert-as modes). */
export function crossReferenceDisplay(
  target: CrossReferenceTarget,
  mode: CrossReferenceMode,
  insertOrder?: number,
): string {
  if (mode === 'label-number') return target.label;
  if (mode === 'text-only') return target.text || target.label;
  if (mode === 'above-below') {
    const where =
      insertOrder === undefined ? 'above' : target.order < insertOrder ? 'above' : 'below';
    return `${target.label} ${where}`;
  }
  // full: label + caption/text where they differ
  return target.text && target.text !== target.label
    ? `${target.label} ${target.text}`
    : target.label;
}
