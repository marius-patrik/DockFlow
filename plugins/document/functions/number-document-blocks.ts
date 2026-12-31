import { levelMarker } from './level-marker';
import { toRoman } from './list-format-to-roman';
import { MULTILEVEL_GALLERY, type MultilevelDef } from './lists';
import { normalizeMultilevel } from './normalize-multilevel';
import { toAlpha } from './to-alpha';

const num = (v: unknown, d: number, lo: number, hi: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
const str = (v: unknown, d: string, max = 64) => (typeof v === 'string' && v ? v.slice(0, max) : d);

function styledCaption(style: CaptionNumberStyle, v: number): string {
  switch (style) {
    case 'lowerAlpha':
      return toAlpha(v);
    case 'upperRoman':
      return toRoman(v);
    case 'lowerRoman':
      return toRoman(v).toLowerCase();
    case 'padded':
      return String(v).padStart(2, '0');
    default:
      return String(v);
  }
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
      const formatted = styledCaption(style, sequence);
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
