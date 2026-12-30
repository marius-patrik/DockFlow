/**
 * Document §2 Home clipboard engine: Paste Special formats, paste
 * options (keep source / merge formatting / text only), smart
 * cut-and-paste spacing, and the Office Clipboard collection
 * (collect, paste all, clear all). Pure functions; the editor
 * supplies clipboard payloads and applies the returned runs.
 * OS clipboard access and the floating paste-options button remain
 * panel wiring.
 */

export type PasteFormat =
  'formatted-text' | 'unformatted-text' | 'html' | 'rtf' | 'picture' | 'linked-object';

export type PasteOption = 'keep-source' | 'merge-formatting' | 'text-only';

export interface PasteRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

export interface PastePayload {
  text?: string;
  html?: string;
  rtf?: string;
  /** Image data URL / file name for picture paste. */
  picture?: string;
  /** Source reference for a linked object. */
  linkedObject?: string;
}

export interface PasteResult {
  format: PasteFormat;
  option: PasteOption;
  runs: PasteRun[];
  /** Picture / linked-object descriptor when format carries one. */
  object?: { kind: 'picture' | 'linked-object'; reference: string };
  /** Named refusal when the payload cannot supply the format. */
  refusal?: string;
}

/** Formats a payload can actually supply, in Word's menu order. */
export function availablePasteFormats(payload: PastePayload): PasteFormat[] {
  const formats: PasteFormat[] = [];
  if (payload.html) formats.push('formatted-text', 'html');
  if (payload.rtf) formats.push('rtf');
  if (payload.text || payload.html || payload.rtf) formats.push('unformatted-text');
  if (payload.picture) formats.push('picture');
  if (payload.linkedObject) formats.push('linked-object');
  return formats;
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

export function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#\d+|[a-z]+);/gi, (_match, body: string) =>
      body.startsWith('#')
        ? String.fromCodePoint(Number(body.slice(1)) || 32)
        : (ENTITIES[body.toLowerCase()] ?? `&${body};`),
    )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Bold/italic/underline runs from simple inline HTML. */
export function htmlToRuns(html: string): PasteRun[] {
  const runs: PasteRun[] = [];
  const stack: { bold: boolean; italic: boolean; underline: boolean }[] = [
    { bold: false, italic: false, underline: false },
  ];
  const parts = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .split(/(<[^>]+>)/g)
    .filter(Boolean);
  for (const part of parts) {
    const tag = part.match(/^<\/?([a-z0-9]+)/i)?.[1]?.toLowerCase();
    if (tag) {
      const closing = part.startsWith('</');
      const top = { ...(stack[stack.length - 1] as (typeof stack)[number]) };
      if (tag === 'b' || tag === 'strong') top.bold = !closing;
      if (tag === 'i' || tag === 'em') top.italic = !closing;
      if (tag === 'u') top.underline = !closing;
      if (tag === 'br' && !closing) runs.push({ text: '\n' });
      if (['b', 'strong', 'i', 'em', 'u'].includes(tag)) {
        if (closing) stack.pop();
        else stack.push(top);
      }
      continue;
    }
    const text = part.replace(/&(#\d+|[a-z]+);/gi, (_m, body: string) =>
      body.startsWith('#')
        ? String.fromCodePoint(Number(body.slice(1)) || 32)
        : (ENTITIES[body.toLowerCase()] ?? `&${body};`),
    );
    if (!text) continue;
    const marks = stack[stack.length - 1] as (typeof stack)[number];
    runs.push({
      text,
      ...(marks.bold ? { bold: true } : {}),
      ...(marks.italic ? { italic: true } : {}),
      ...(marks.underline ? { underline: true } : {}),
    });
  }
  return runs;
}

/** Plain text out of RTF: drop groups' control words, keep \'hh and \par. */
export function rtfToText(rtf: string): string {
  return rtf
    .replace(/\\'([0-9a-f]{2})/gi, (_match, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    )
    .replace(/\\par\b ?/g, '\n')
    .replace(/\\tab\b ?/g, '\t')
    .replace(/\\[a-z]+-?\d* ?/gi, '')
    .replace(/[{}]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function payloadText(payload: PastePayload): string {
  if (payload.text) return payload.text;
  if (payload.html) return htmlToText(payload.html);
  if (payload.rtf) return rtfToText(payload.rtf);
  return '';
}

/**
 * Paste Special: render the payload in the chosen format under the
 * chosen paste option. Merge formatting keeps emphasis marks but
 * drops source-only styling; text-only drops every mark.
 */
export function pasteSpecial(
  payload: PastePayload,
  format: PasteFormat,
  option: PasteOption = 'keep-source',
): PasteResult {
  if (!availablePasteFormats(payload).includes(format))
    return {
      format,
      option,
      runs: [],
      refusal: `Clipboard payload has no ${format} representation.`,
    };
  if (format === 'picture' || format === 'linked-object')
    return {
      format,
      option,
      runs: [],
      object: {
        kind: format,
        reference: (format === 'picture' ? payload.picture : payload.linkedObject) ?? '',
      },
    };
  let runs: PasteRun[];
  if (format === 'formatted-text' || format === 'html')
    runs = payload.html ? htmlToRuns(payload.html) : [{ text: payloadText(payload) }];
  else runs = [{ text: payloadText(payload) }];
  if (option === 'text-only') runs = [{ text: runs.map((run) => run.text).join('') }];
  return { format, option, runs };
}

/** Default paste behaviour per source context (Word Options > Advanced). */
export interface PasteDefaults {
  withinDocument: PasteOption;
  betweenDocuments: PasteOption;
  fromOtherPrograms: PasteOption;
}

export const DEFAULT_PASTE_DEFAULTS: PasteDefaults = {
  withinDocument: 'keep-source',
  betweenDocuments: 'keep-source',
  fromOtherPrograms: 'keep-source',
};

const PASTE_OPTIONS: readonly PasteOption[] = ['keep-source', 'merge-formatting', 'text-only'];

export function normalizePasteDefaults(raw: unknown): PasteDefaults {
  const source = (raw ?? {}) as Record<string, unknown>;
  const pick = (value: unknown, fallback: PasteOption): PasteOption =>
    PASTE_OPTIONS.includes(value as PasteOption) ? (value as PasteOption) : fallback;
  return {
    withinDocument: pick(source.withinDocument, DEFAULT_PASTE_DEFAULTS.withinDocument),
    betweenDocuments: pick(source.betweenDocuments, DEFAULT_PASTE_DEFAULTS.betweenDocuments),
    fromOtherPrograms: pick(source.fromOtherPrograms, DEFAULT_PASTE_DEFAULTS.fromOtherPrograms),
  };
}

/**
 * Smart cut-and-paste: when pasting mid-sentence, ensure exactly one
 * space at each seam that joins two word characters, and never add
 * space before closing punctuation.
 */
export function smartPasteSpacing(before: string, pasted: string, after: string): string {
  let text = pasted;
  const word = /[\p{L}\p{N}]/u;
  if (before && word.test(before.slice(-1)) && word.test(text.slice(0, 1))) text = ` ${text}`;
  if (
    after &&
    word.test(text.slice(-1)) &&
    word.test(after.slice(0, 1)) &&
    !/^[.,;:!?)]/.test(after)
  )
    text = `${text} `;
  return text;
}

export interface ClipboardItem {
  id: string;
  text: string;
  source?: string;
}

export interface ClipboardCollection {
  items: ClipboardItem[];
  /** Adjustable cap; Word collects up to 24 items. */
  maxItems: number;
}

export function emptyClipboard(maxItems = 24): ClipboardCollection {
  return { items: [], maxItems: Math.max(1, Math.min(200, Math.floor(maxItems) || 24)) };
}

/** Collect: newest first, exact duplicates move to the front. */
export function collectClipboardItem(
  collection: ClipboardCollection,
  item: ClipboardItem,
): ClipboardCollection {
  const text = item.text;
  if (!text) return collection;
  const rest = collection.items.filter((entry) => entry.text !== text);
  return { ...collection, items: [{ ...item, text }, ...rest].slice(0, collection.maxItems) };
}

export function pasteAllClipboard(collection: ClipboardCollection): string {
  return [...collection.items]
    .reverse()
    .map((item) => item.text)
    .join('\n');
}

export function clearClipboard(collection: ClipboardCollection): ClipboardCollection {
  return { items: [], maxItems: collection.maxItems };
}
