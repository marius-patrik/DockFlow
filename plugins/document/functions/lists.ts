/**
 * Lists & multilevel (Word §15): 9-level definitions, gallery presets,
 * legal numbering, numbering-value/restart state, promote/demote,
 * list styles, heading outline numbering, one document numbering pass
 * (headings, chapter captions, list numbering inside tables) and OOXML
 * abstractNum round-trip. Pure + junk-tolerant; editor attrs stay in
 * list-format.ts.
 */
import { type NumberFormat, toAlpha, toRoman } from './list-format';

export type FollowWith = 'tab' | 'space' | 'nothing';
export interface ListLevelDef {
  format: string; // template with %1..%9
  style: NumberFormat | 'bullet' | 'none';
  bullet: string;
  bulletFont: string;
  bulletSizePt: number;
  bulletColour: string;
  pictureBullet: string | null;
  indentCm: number;
  hangingCm: number;
  follow: FollowWith;
  linkedStyle: string | null;
  restartAfter: number | null;
  legal: boolean;
}
export interface MultilevelDef {
  id: string;
  name: string;
  levels: ListLevelDef[];
}
export interface ListStyle {
  id: string;
  name: string;
  builtin: boolean;
  def: MultilevelDef;
}

const lvl = (i: number, patch: Partial<ListLevelDef> = {}): ListLevelDef => ({
  format: `%${i + 1}.`,
  style: 'decimal',
  bullet: '•',
  bulletFont: 'Symbol',
  bulletSizePt: 11,
  bulletColour: '#000000',
  pictureBullet: null,
  indentCm: 0.63 * (i + 1),
  hangingCm: 0.63,
  follow: 'tab',
  linkedStyle: null,
  restartAfter: i === 0 ? null : i - 1,
  legal: false,
  ...patch,
});
const mk = (id: string, name: string, fn: (i: number) => Partial<ListLevelDef>): MultilevelDef => ({
  id,
  name,
  levels: Array.from({ length: 9 }, (_, i) => lvl(i, fn(i))),
});

export const MULTILEVEL_GALLERY: MultilevelDef[] = [
  mk('legal', 'Legal', (i) => ({
    legal: true,
    format: Array.from({ length: i + 1 }, (_, j) => `%${j + 1}`).join('.') + '.',
  })),
  mk('headings', 'Headings linked', (i) => ({
    linkedStyle: `Heading ${i + 1}`,
    format: Array.from({ length: i + 1 }, (_, j) => `%${j + 1}`).join('.') + '.',
  })),
  mk('outline', 'Outline', (i) => ({
    style:
      (
        [
          'upperRoman',
          'upperAlpha',
          'decimal',
          'lowerAlpha',
          'decimalParen',
          'lowerRoman',
          'lowerAlpha',
          'decimal',
          'lowerAlpha',
        ] as const
      )[i] ?? 'decimal',
    format: `%${i + 1}.`,
  })),
  mk('bullets', 'Bullets', (i) => ({
    style: 'bullet',
    bullet: ['•', '○', '▪'][i % 3] ?? '•',
    format: '',
  })),
  mk('decimal', 'Decimal multilevel', (i) => ({
    format: Array.from({ length: i + 1 }, (_, j) => `%${j + 1}`).join('.') + '.',
  })),
];

const num = (v: unknown, d: number, lo: number, hi: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
const str = (v: unknown, d: string, max = 64) => (typeof v === 'string' && v ? v.slice(0, max) : d);

export function normalizeMultilevel(raw: unknown): MultilevelDef {
  const r = (raw ?? {}) as Record<string, unknown>;
  const levels = Array.isArray(r.levels) ? r.levels : [];
  return {
    id: str(r.id, 'custom'),
    name: str(r.name, 'Custom list'),
    levels: Array.from({ length: 9 }, (_, i) => {
      const l = (levels[i] ?? {}) as Record<string, unknown>;
      const base = lvl(i);
      return {
        ...base,
        format: str(l.format, base.format, 32),
        style: (
          [
            'decimal',
            'decimalParen',
            'lowerAlpha',
            'upperAlpha',
            'lowerRoman',
            'upperRoman',
            'padded',
            'bullet',
            'none',
          ] as const
        ).includes(l.style as never)
          ? (l.style as ListLevelDef['style'])
          : base.style,
        bullet: str(l.bullet, base.bullet, 4),
        bulletFont: str(l.bulletFont, base.bulletFont),
        bulletSizePt: num(l.bulletSizePt, base.bulletSizePt, 6, 72),
        bulletColour: /^#[0-9a-f]{6}$/i.test(String(l.bulletColour))
          ? String(l.bulletColour)
          : base.bulletColour,
        pictureBullet:
          typeof l.pictureBullet === 'string' && l.pictureBullet.startsWith('data:image/')
            ? l.pictureBullet.slice(0, 200000)
            : null,
        indentCm: num(l.indentCm, base.indentCm, 0, 10),
        hangingCm: num(l.hangingCm, base.hangingCm, 0, 5),
        follow: (['tab', 'space', 'nothing'] as const).includes(l.follow as never)
          ? (l.follow as FollowWith)
          : 'tab',
        linkedStyle: typeof l.linkedStyle === 'string' ? l.linkedStyle.slice(0, 64) : null,
        restartAfter:
          typeof l.restartAfter === 'number'
            ? Math.min(8, Math.max(0, Math.round(l.restartAfter)))
            : base.restartAfter,
        legal: l.legal === true,
      };
    }),
  };
}

function styled(style: ListLevelDef['style'], v: number, legal: boolean): string {
  if (legal) return String(v).padStart(2, '0');
  switch (style) {
    case 'lowerAlpha':
      return toAlpha(v);
    case 'upperAlpha':
      return toAlpha(v).toUpperCase();
    case 'lowerRoman':
      return toRoman(v).toLowerCase();
    case 'upperRoman':
      return toRoman(v);
    case 'padded':
      return String(v).padStart(2, '0');
    default:
      return String(v);
  }
}
/** Marker for item at `path` (1-based counters per level). */
export function levelMarker(def: MultilevelDef, path: number[]): string {
  const level = Math.min(8, Math.max(0, path.length - 1));
  const l = def.levels[level]!;
  if (l.style === 'none') return '';
  if (l.style === 'bullet') return l.pictureBullet ? '▣' : l.bullet;
  return l.format.replace(/%([1-9])/g, (_, d) => {
    const idx = Number(d) - 1;
    return styled(def.levels[idx]!.style, path[idx] ?? 1, l.legal);
  });
}

export interface NumberingState {
  mode: 'new' | 'continue' | 'set';
  value: number;
  resumed: boolean;
}
export function applyNumberingValue(prev: number, input: Partial<NumberingState>): NumberingState {
  const mode = input.mode === 'continue' || input.mode === 'set' ? input.mode : 'new';
  const value =
    mode === 'continue'
      ? Math.max(0, prev) + 1
      : Math.min(9999, Math.max(0, Math.round(input.value ?? 1)));
  return { mode, value, resumed: mode === 'continue' };
}

export interface ListItem {
  text: string;
  level: number;
}
export function promoteDemote(items: ListItem[], index: number, dir: 1 | -1): ListItem[] {
  return items.map((it, i) =>
    i === index ? { ...it, level: Math.min(8, Math.max(0, it.level + dir)) } : it,
  );
}

export const BUILTIN_LIST_STYLES: ListStyle[] = MULTILEVEL_GALLERY.map((def) => ({
  id: def.id,
  name: def.name,
  builtin: true,
  def,
}));
export function upsertListStyle(styles: ListStyle[], style: ListStyle): ListStyle[] {
  const clean = { ...style, builtin: false, def: normalizeMultilevel(style.def) };
  return [...styles.filter((s) => s.id !== clean.id), clean].slice(0, 50);
}
export function removeListStyle(styles: ListStyle[], id: string): ListStyle[] {
  return styles.filter((s) => s.id !== id || s.builtin);
}

/** Chapter/outline numbers for headings: [{level}] -> ["1","1.1",...] */
export function outlineNumber(headings: Array<{ level: number }>, legal = false): string[] {
  const counters = Array(9).fill(0);
  return headings.map(({ level }) => {
    const l = Math.min(8, Math.max(0, Math.round(level) || 0));
    counters[l] += 1;
    for (let i = l + 1; i < 9; i++) counters[i] = 0;
    for (let i = 0; i < l; i++) if (!counters[i]) counters[i] = 1;
    return counters
      .slice(0, l + 1)
      .map((v) => (legal ? String(v).padStart(2, '0') : v))
      .join('.');
  });
}

export type CaptionNumberStyle = 'decimal' | 'padded' | 'lowerAlpha' | 'upperRoman' | 'lowerRoman';
export interface NumberedBlockResult {
  /** Index of the block in the input array (junk blocks are skipped). */
  index: number;
  kind: 'heading' | 'caption' | 'table' | 'listItem';
  /** Heading outline, caption number (e.g. "2-1") or list marker. */
  number: string;
  /** Caption label, when kind is caption. */
  label?: string;
  /** Table only: markers[row][cell][item], row-major continuation. */
  markers?: string[][][];
}

/**
 * One numbering pass over a document's blocks in order (§15: numbering
 * in tables, headings and captions with chapter numbering). Headings
 * advance the outline counters; a caption with `includeChapter` is
 * numbered `<chapter><separator><sequence>` where the chapter is the
 * outline prefix at `chapterLevel` (default Heading 1) and the
 * sequence restarts for each label when that chapter changes, as in
 * Word; captions without a chapter number continuously per label.
 * List items inside a table continue across cells in row-major order
 * (multilevel paths honoured, `restart`/`setValue` per item) and a
 * new table restarts unless it sets `continueNumbering`; body
 * `listItem` blocks keep their own counters, untouched by tables.
 * Junk-tolerant: unknown block kinds are skipped, values clamped.
 */
export function numberDocumentBlocks(
  blocks: readonly unknown[],
  def: MultilevelDef = MULTILEVEL_GALLERY[4]!,
): NumberedBlockResult[] {
  const cleanDef = normalizeMultilevel(def);
  const headingCounters = Array(9).fill(0) as number[];
  const captionSeq = new Map<string, number>();
  const bodyPath: number[] = [];
  const tablePath: number[] = [];
  const results: NumberedBlockResult[] = [];

  const advance = (path: number[], item: Record<string, unknown>): string => {
    const level = Math.min(8, Math.max(0, Math.round(num(item.level, 0, 0, 8))));
    for (let i = 0; i < level; i++) if (!path[i]) path[i] = 1;
    if (item.restart === true) path[level] = 1;
    else if (typeof item.setValue === 'number' && Number.isFinite(item.setValue))
      path[level] = Math.min(9999, Math.max(0, Math.round(item.setValue)));
    else path[level] = (path[level] ?? 0) + 1;
    path.length = level + 1;
    return levelMarker(cleanDef, path);
  };

  blocks.slice(0, 5000).forEach((raw, index) => {
    const block = (raw ?? {}) as Record<string, unknown>;
    if (block.kind === 'heading') {
      const level = Math.min(8, Math.max(0, Math.round(num(block.level, 0, 0, 8))));
      headingCounters[level] = (headingCounters[level] ?? 0) + 1;
      for (let i = level + 1; i < 9; i++) headingCounters[i] = 0;
      for (let i = 0; i < level; i++) if (!headingCounters[i]) headingCounters[i] = 1;
      results.push({
        index,
        kind: 'heading',
        number: headingCounters.slice(0, level + 1).join('.'),
      });
    } else if (block.kind === 'caption') {
      const label = str(block.label, 'Figure', 100);
      const chapterLevel = Math.min(8, Math.max(0, Math.round(num(block.chapterLevel, 0, 0, 8))));
      const chapter = headingCounters.slice(0, chapterLevel + 1).join('.');
      const includeChapter = block.includeChapter === true && headingCounters[0]! > 0;
      const key = includeChapter ? `${label}\u0000${chapter}` : label;
      const sequence = (captionSeq.get(key) ?? 0) + 1;
      captionSeq.set(key, sequence);
      const style = (
        ['decimal', 'padded', 'lowerAlpha', 'upperRoman', 'lowerRoman'] as const
      ).includes(block.style as never)
        ? (block.style as CaptionNumberStyle)
        : 'decimal';
      const separator = ['-', '.', ':', '–'].includes(String(block.separator))
        ? String(block.separator)
        : '-';
      const formatted = styled(style, sequence, false);
      results.push({
        index,
        kind: 'caption',
        label,
        number: includeChapter ? `${chapter}${separator}${formatted}` : formatted,
      });
    } else if (block.kind === 'table') {
      if (block.continueNumbering !== true) tablePath.length = 0;
      const rows = Array.isArray(block.rows) ? block.rows.slice(0, 500) : [];
      const markers = rows.map((row) =>
        (Array.isArray(row) ? row.slice(0, 100) : []).map((cell) => {
          const items =
            cell && typeof cell === 'object' && Array.isArray((cell as { items?: unknown }).items)
              ? ((cell as { items: unknown[] }).items.slice(0, 500) as unknown[])
              : [];
          return items.map((item) => advance(tablePath, (item ?? {}) as Record<string, unknown>));
        }),
      );
      results.push({ index, kind: 'table', number: '', markers });
    } else if (block.kind === 'listItem') {
      results.push({ index, kind: 'listItem', number: advance(bodyPath, block) });
    }
  });
  return results;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const NUMFMT: Record<string, string> = {
  decimal: 'decimal',
  decimalParen: 'decimal',
  lowerAlpha: 'lowerLetter',
  upperAlpha: 'upperLetter',
  lowerRoman: 'lowerRoman',
  upperRoman: 'upperRoman',
  padded: 'decimalZero',
  bullet: 'bullet',
  none: 'none',
};
export function abstractNumXml(
  def: MultilevelDef,
  abstractId = 0,
  overrides: Record<number, number> = {},
): string {
  const levels = def.levels
    .map(
      (l, i) =>
        `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${NUMFMT[l.style]}"/>` +
        (l.restartAfter !== null ? `<w:lvlRestart w:val="${l.restartAfter + 1}"/>` : '') +
        `<w:lvlText w:val="${esc(l.style === 'bullet' ? l.bullet : l.format)}"/>` +
        `<w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${Math.round(l.indentCm * 567)}" w:hanging="${Math.round(l.hangingCm * 567)}"/></w:pPr>` +
        `<w:rPr><w:rFonts w:ascii="${esc(l.bulletFont)}"/><w:color w:val="${l.bulletColour.slice(1)}"/><w:sz w:val="${Math.round(l.bulletSizePt * 2)}"/></w:rPr></w:lvl>`,
    )
    .join('');
  const ov = Object.entries(overrides)
    .map(
      ([lvlIdx, start]) =>
        `<w:lvlOverride w:ilvl="${lvlIdx}"><w:startOverride w:val="${start}"/></w:lvlOverride>`,
    )
    .join('');
  return (
    `<w:abstractNum w:abstractNumId="${abstractId}"><w:name w:val="${esc(def.name)}"/>${levels}</w:abstractNum>` +
    `<w:num w:numId="${abstractId + 1}"><w:abstractNumId w:val="${abstractId}"/>${ov}</w:num>`
  );
}
export function parseAbstractNumXml(xml: string): {
  def: MultilevelDef;
  overrides: Record<number, number>;
} {
  const name = /<w:name w:val="([^"]*)"/.exec(xml)?.[1] ?? 'Imported list';
  const rev = Object.fromEntries(Object.entries(NUMFMT).map(([k, v]) => [v, k]));
  const levels: unknown[] = [];
  for (const m of xml.matchAll(/<w:lvl w:ilvl="(\d)">([\s\S]*?)<\/w:lvl>/g)) {
    const body = m[2] ?? '';
    levels[Number(m[1])] = {
      style: rev[/<w:numFmt w:val="([^"]+)"/.exec(body)?.[1] ?? 'decimal'] ?? 'decimal',
      format:
        /<w:lvlText w:val="([^"]*)"/
          .exec(body)?.[1]
          ?.replace(/&quot;/g, '"')
          .replace(/&lt;/g, '<')
          .replace(/&amp;/g, '&') ?? '',
      bullet: /<w:lvlText w:val="([^"]*)"/.exec(body)?.[1] ?? '•',
      indentCm: Number(/w:left="(\d+)"/.exec(body)?.[1] ?? 357) / 567,
      hangingCm: Number(/w:hanging="(\d+)"/.exec(body)?.[1] ?? 357) / 567,
      restartAfter: /<w:lvlRestart w:val="(\d+)"/.test(body)
        ? Number(/<w:lvlRestart w:val="(\d+)"/.exec(body)![1]) - 1
        : null,
    };
  }
  const overrides: Record<number, number> = {};
  for (const m of xml.matchAll(/<w:lvlOverride w:ilvl="(\d)"><w:startOverride w:val="(\d+)"/g))
    overrides[Number(m[1])] = Number(m[2]);
  return { def: normalizeMultilevel({ id: 'imported', name, levels }), overrides };
}
