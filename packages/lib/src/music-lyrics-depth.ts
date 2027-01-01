/**
 * Music lyrics depth (slice 40, .agents/requirements/music-lyrics-depth.md).
 * Pure engine: enhanced (A2 word-tag) LRC parsing, karaoke word
 * progress, embedded-tag and sidecar extraction, translation
 * alignment, romanisation, availability badges, snippet sharing
 * and lyrics save planning. No I/O, no new dependency.
 */

export interface LyricWord {
  atMs: number;
  text: string;
}

export interface LyricLine {
  atMs: number;
  text: string;
  words: LyricWord[];
}

export interface ParsedLyrics {
  metadata: Record<string, string>;
  offsetMs: number;
  lines: LyricLine[];
  plainLines: string[];
  synced: boolean;
  wordSynced: boolean;
}

export const STAMP = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
export const WORD_STAMP = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g;
export const META_TAG = /^\[([a-zA-Z#]+):([^\]]*)\]\s*$/;

function stampMs(minutes: string, seconds: string, fraction?: string): number {
  const frac = fraction ? Number(fraction.padEnd(3, '0')) : 0;
  return Number(minutes) * 60_000 + Number(seconds) * 1000 + frac;
}

function parseWords(rest: string, offsetMs: number): { text: string; words: LyricWord[] } {
  const words: LyricWord[] = [];
  let text = '';
  let lastIndex = 0;
  let pendingAt: number | null = null;
  for (const match of rest.matchAll(WORD_STAMP)) {
    const before = rest.slice(lastIndex, match.index);
    if (pendingAt != null && before.trim()) {
      words.push({ atMs: Math.max(0, pendingAt + offsetMs), text: before.trim() });
    }
    text += before;
    pendingAt = stampMs(match[1] ?? '0', match[2] ?? '0', match[3]);
    lastIndex = (match.index ?? 0) + match[0].length;
  }
  const tail = rest.slice(lastIndex);
  if (pendingAt != null && tail.trim()) {
    words.push({ atMs: Math.max(0, pendingAt + offsetMs), text: tail.trim() });
  }
  text += tail;
  return { text: text.replace(/\s+/g, ' ').trim(), words };
}

/** Parse LRC / enhanced A2 lyrics; plain text becomes plainLines. */
export function parseEnhancedLyrics(input: string | null | undefined): ParsedLyrics {
  const metadata: Record<string, string> = {};
  const lines: LyricLine[] = [];
  const plainLines: string[] = [];
  if (!input) {
    return { metadata, offsetMs: 0, lines, plainLines, synced: false, wordSynced: false };
  }
  const rawLines = input.split(/\r?\n/);
  for (const raw of rawLines) {
    const meta = META_TAG.exec(raw.trim());
    if (meta && !/^\d+$/.test(meta[1] ?? '')) {
      metadata[(meta[1] ?? '').toLowerCase()] = (meta[2] ?? '').trim();
    }
  }
  const offsetMs = Number.parseInt(metadata.offset ?? '0', 10) || 0;
  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed || META_TAG.test(trimmed)) continue;
    const stamps = [...raw.matchAll(STAMP)];
    if (stamps.length === 0) {
      const plain = raw.replace(WORD_STAMP, '').trim();
      if (plain) plainLines.push(plain);
      continue;
    }
    const rest = raw.replace(STAMP, '');
    const { text, words } = parseWords(rest, offsetMs);
    for (const stamp of stamps) {
      lines.push({
        atMs: Math.max(0, stampMs(stamp[1] ?? '0', stamp[2] ?? '0', stamp[3]) + offsetMs),
        text,
        words,
      });
    }
  }
  lines.sort((a, b) => a.atMs - b.atMs);
  return {
    metadata,
    offsetMs,
    lines,
    plainLines,
    synced: lines.length > 0,
    wordSynced: lines.some((line) => line.words.length > 0),
  };
}

/** Active word + within-word fraction for karaoke highlighting. */
export function karaokeProgress(
  line: LyricLine,
  positionMs: number,
  nextLineAtMs?: number,
): { wordIndex: number; fraction: number; wordSynced: boolean } {
  if (line.words.length === 0) {
    const end = nextLineAtMs ?? line.atMs + 4000;
    const span = Math.max(1, end - line.atMs);
    return {
      wordIndex: -1,
      fraction: Math.min(1, Math.max(0, (positionMs - line.atMs) / span)),
      wordSynced: false,
    };
  }
  let wordIndex = -1;
  for (let i = 0; i < line.words.length; i += 1) {
    if ((line.words[i]?.atMs ?? Infinity) <= positionMs) wordIndex = i;
    else break;
  }
  if (wordIndex < 0) return { wordIndex, fraction: 0, wordSynced: true };
  const start = line.words[wordIndex]?.atMs ?? line.atMs;
  const end = line.words[wordIndex + 1]?.atMs ?? nextLineAtMs ?? start + 1000;
  const span = Math.max(1, end - start);
  return {
    wordIndex,
    fraction: Math.min(1, Math.max(0, (positionMs - start) / span)),
    wordSynced: true,
  };
}

export const EMBEDDED_FIELDS = [
  'SYLT',
  'USLT',
  'LYRICS',
  'UNSYNCEDLYRICS',
  'UNSYNCED LYRICS',
  '©lyr',
  'lyrics',
  'embeddedLyrics',
] as const;

function tagText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(tagText).filter(Boolean).join('\n');
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of ['text', 'lyrics', 'value']) {
      const found = tagText(record[key]);
      if (found) return found;
    }
  }
  return '';
}

/** Extract lyrics from embedded tag shapes (USLT/SYLT/©lyr/…). */
export function extractEmbeddedLyrics(tags: Record<string, unknown> | null | undefined): {
  found: boolean;
  field: string | null;
  parsed: ParsedLyrics;
} {
  if (tags) {
    for (const field of EMBEDDED_FIELDS) {
      const raw = tagText(tags[field]).trim();
      // Language-prefixed USLT payloads arrive as "eng\0text" or "eng:text".
      const cleaned = raw.replace(/^[a-z]{3}[\0:]/, '').trim();
      if (cleaned) {
        return { found: true, field, parsed: parseEnhancedLyrics(cleaned) };
      }
    }
  }
  return { found: false, field: null, parsed: parseEnhancedLyrics('') };
}

/** Sidecar file name for a track file ("Song.flac" → "Song.lrc"). */
export function sidecarLyricsName(trackFileName: string): string {
  const base = trackFileName.split(/[\\/]/).pop() ?? trackFileName;
  const dot = base.lastIndexOf('.');
  return `${dot > 0 ? base.slice(0, dot) : base}.lrc`;
}

/** Validate + parse a sidecar .lrc file. */
export function parseSidecarLyrics(
  fileName: string,
  content: string,
): { ok: boolean; reason: string; parsed: ParsedLyrics } {
  if (!/\.lrc$/i.test(fileName.trim())) {
    return { ok: false, reason: 'not-an-lrc-file', parsed: parseEnhancedLyrics('') };
  }
  const parsed = parseEnhancedLyrics(content);
  if (!parsed.synced && parsed.plainLines.length === 0) {
    return { ok: false, reason: 'empty-lyrics', parsed };
  }
  return { ok: true, reason: parsed.synced ? 'synced' : 'plain', parsed };
}

export interface AlignedLyricPair {
  primary: string;
  translation: string | null;
  atMs: number | null;
}

/** Side-by-side translation pairing (timestamp-nearest or index). */
export function alignLyricsTranslation(
  primary: ParsedLyrics,
  translation: ParsedLyrics,
  toleranceMs = 1500,
): { pairs: AlignedLyricPair[]; paired: number; total: number; coverage: number } {
  const pairs: AlignedLyricPair[] = [];
  if (primary.synced && translation.synced) {
    const used = new Set<number>();
    for (const line of primary.lines) {
      let best = -1;
      let bestDelta = Infinity;
      translation.lines.forEach((candidate, index) => {
        if (used.has(index)) return;
        const delta = Math.abs(candidate.atMs - line.atMs);
        if (delta < bestDelta) {
          bestDelta = delta;
          best = index;
        }
      });
      if (best >= 0 && bestDelta <= toleranceMs) {
        used.add(best);
        pairs.push({
          primary: line.text,
          translation: translation.lines[best]?.text ?? null,
          atMs: line.atMs,
        });
      } else {
        pairs.push({ primary: line.text, translation: null, atMs: line.atMs });
      }
    }
  } else {
    const primaryText = primary.synced
      ? primary.lines.map((line) => line.text)
      : primary.plainLines;
    const translationText = translation.synced
      ? translation.lines.map((line) => line.text)
      : translation.plainLines;
    primaryText.forEach((text, index) => {
      pairs.push({ primary: text, translation: translationText[index] ?? null, atMs: null });
    });
  }
  const paired = pairs.filter((pair) => pair.translation != null).length;
  return {
    pairs,
    paired,
    total: pairs.length,
    coverage: pairs.length === 0 ? 0 : paired / pairs.length,
  };
}

export const CYRILLIC: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
  є: 'ye',
  і: 'i',
  ї: 'yi',
  ґ: 'g',
};
export const GREEK: Record<string, string> = {
  α: 'a',
  β: 'v',
  γ: 'g',
  δ: 'd',
  ε: 'e',
  ζ: 'z',
  η: 'i',
  θ: 'th',
  ι: 'i',
  κ: 'k',
  λ: 'l',
  μ: 'm',
  ν: 'n',
  ξ: 'x',
  ο: 'o',
  π: 'p',
  ρ: 'r',
  σ: 's',
  ς: 's',
  τ: 't',
  υ: 'y',
  φ: 'f',
  χ: 'ch',
  ψ: 'ps',
  ω: 'o',
};

export type LyricsScript = 'latin' | 'cyrillic' | 'greek' | 'cjk' | 'other' | 'none';

/** Dominant script of a lyrics text, for the romanisation toggle. */
export function lyricsScript(text: string): LyricsScript {
  const counts: Record<LyricsScript, number> = {
    latin: 0,
    cyrillic: 0,
    greek: 0,
    cjk: 0,
    other: 0,
    none: 0,
  };
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if ((code >= 0x41 && code <= 0x24f) || (code >= 0x1e00 && code <= 0x1eff)) counts.latin += 1;
    else if (code >= 0x400 && code <= 0x4ff) counts.cyrillic += 1;
    else if (code >= 0x370 && code <= 0x3ff) counts.greek += 1;
    else if (
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0x3040 && code <= 0x30ff) ||
      (code >= 0xac00 && code <= 0xd7af)
    ) {
      counts.cjk += 1;
    } else if (/\p{L}/u.test(char)) counts.other += 1;
  }
  const best = (Object.entries(counts) as Array<[LyricsScript, number]>)
    .filter(([script]) => script !== 'none')
    .sort((a, b) => b[1] - a[1])[0];
  return best && best[1] > 0 ? best[0] : 'none';
}

/**
 * Romanise Cyrillic/Greek and fold Latin diacritics. CJK and other
 * scripts pass through unchanged with `changed: false` stated —
 * no invented readings.
 */
export function romaniseLyrics(text: string): {
  text: string;
  script: LyricsScript;
  changed: boolean;
} {
  const script = lyricsScript(text);
  let out = '';
  for (const char of text) {
    const lower = char.toLowerCase();
    const mapped = CYRILLIC[lower] ?? GREEK[lower];
    if (mapped != null) {
      out += char === lower ? mapped : mapped.charAt(0).toUpperCase() + mapped.slice(1);
    } else {
      out += char;
    }
  }
  out = out.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return { text: out, script, changed: out !== text };
}

/** Track-list lyrics badge verdict; best source named. */
export function lyricsAvailability(input: {
  synced?: boolean | undefined;
  plain?: boolean | undefined;
  embedded?: boolean | undefined;
  sidecar?: boolean | undefined;
}): { badge: 'synced' | 'plain' | 'none'; source: string | null } {
  if (input.synced) return { badge: 'synced', source: 'synced' };
  if (input.sidecar) return { badge: 'synced', source: 'sidecar' };
  if (input.embedded) return { badge: 'plain', source: 'embedded' };
  if (input.plain) return { badge: 'plain', source: 'plain' };
  return { badge: 'none', source: null };
}

function formatStamp(atMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(atMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const centis = Math.floor((atMs % 1000) / 10);
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  const cc = String(centis).padStart(2, '0');
  return `[${mm}:${ss}.${cc}]`;
}

/** Selected lines as a shareable text card with credit. */
export function shareLyricSnippet(
  lines: LyricLine[],
  range: { fromIndex: number; toIndex: number },
  credit: { title?: string | undefined; artist?: string | undefined },
): { ok: boolean; reason: string; card: string; lineCount: number } {
  const from = Math.max(0, Math.min(range.fromIndex, range.toIndex));
  const to = Math.min(lines.length - 1, Math.max(range.fromIndex, range.toIndex));
  const selected = lines.slice(from, to + 1).filter((line) => line.text.trim());
  if (selected.length === 0) {
    return { ok: false, reason: 'empty-selection', card: '', lineCount: 0 };
  }
  const capped = selected.slice(0, 8);
  const creditLine = [credit.artist, credit.title].filter(Boolean).join(' — ');
  const card = [...capped.map((line) => line.text), creditLine ? `— ${creditLine}` : '']
    .filter(Boolean)
    .join('\n');
  return {
    ok: true,
    reason: selected.length > capped.length ? 'capped-at-8-lines' : 'ok',
    card,
    lineCount: capped.length,
  };
}

/** Serialise timed lines (+ metadata) back to LRC text. */
export function serializeLyricsLrc(
  lines: LyricLine[],
  metadata: Record<string, string> = {},
): string {
  const head = ['ti', 'ar', 'al', 'by']
    .filter((key) => metadata[key])
    .map((key) => `[${key}:${metadata[key]}]`);
  const body = [...lines]
    .sort((a, b) => a.atMs - b.atMs)
    .map((line) => {
      if (line.words.length === 0) return `${formatStamp(line.atMs)}${line.text}`;
      const words = line.words
        .map((word) => `<${formatStamp(word.atMs).slice(1, -1)}>${word.text}`)
        .join(' ');
      return `${formatStamp(line.atMs)}${words}`;
    });
  return [...head, ...body].join('\n');
}

/**
 * Lyrics editing save plan: sidecar .lrc or embedded tag, with
 * validation. The write itself goes through existing file/tag
 * paths; this is the checked contract for it.
 */
export function planLyricsSave(input: {
  target: 'sidecar' | 'embedded';
  lines?: LyricLine[] | undefined;
  plain?: string | undefined;
  trackFileName?: string | undefined;
  metadata?: Record<string, string> | undefined;
}): {
  ok: boolean;
  problems: string[];
  fileName: string | null;
  tagField: string | null;
  content: string;
  undo: string;
} {
  const problems: string[] = [];
  const lines = input.lines ?? [];
  const plain = (input.plain ?? '').trim();
  if (lines.length === 0 && !plain) problems.push('no-lyrics-content');
  for (let i = 1; i < lines.length; i += 1) {
    if ((lines[i]?.atMs ?? 0) < (lines[i - 1]?.atMs ?? 0)) {
      problems.push('timestamps-not-monotonic');
      break;
    }
  }
  if (input.target === 'sidecar' && !input.trackFileName) {
    problems.push('track-file-name-required');
  }
  const content = lines.length > 0 ? serializeLyricsLrc(lines, input.metadata) : plain;
  return {
    ok: problems.length === 0,
    problems,
    fileName:
      input.target === 'sidecar' && input.trackFileName
        ? sidecarLyricsName(input.trackFileName)
        : null,
    tagField: input.target === 'embedded' ? (lines.length > 0 ? 'SYLT' : 'USLT') : null,
    content,
    undo:
      input.target === 'sidecar'
        ? 'Delete or restore the previous .lrc sidecar to undo.'
        : 'Restore the previous embedded lyrics tag to undo.',
  };
}
