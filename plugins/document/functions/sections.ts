import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { normalizeHeaderFooter } from '@/lib/document/header-footer';
import { CONTRACT_PAPER_CM, normalizeColumns, normalizeLineNumbers } from '@/lib/document/layout';
import type {
  HeaderFooterConfig,
  PageSetup,
  SectionProperties,
  SectionStartType,
  SubdocumentEntry,
  TiptapNode,
} from '@dockflow/lib/document-types';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { normalizeHeaderFooter } from './header-footer';
import { CONTRACT_PAPER_CM, normalizeColumns, normalizeLineNumbers } from './layout';

/**
 * Sections, Headers & Footers engine (.agents/notes/requirements/document-sections.md,
 * Word parity §12): section model with Word sectPr semantics (the
 * break carries the ending section's properties; the final section
 * uses the document PageSetup), insert/delete/start-type/link ops
 * over the document JSON, per-section page numbering, Typst clauses,
 * docx sectPr generate/parse, and master-document subdocument ops.
 * Pure — panel, server procedures (auto-MCP) and export share it.
 */

export const SECTION_START_TYPES: SectionStartType[] = [
  'next-page',
  'continuous',
  'even-page',
  'odd-page',
];

const PAPERS = ['a4', 'us-letter', 'a5', 'a3'] as const;

function num(value: unknown, min: number, max: number): number | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : undefined;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return allowed.includes(value as T) ? (value as T) : undefined;
}

/** Junk-tolerant normalisation; unknown keys dropped, caps honoured. */
export function normalizeSectionProperties(value: unknown): SectionProperties {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const out: SectionProperties = {};
  const paper = oneOf(raw.paper, PAPERS);
  if (paper) out.paper = paper;
  const orientation = oneOf(raw.orientation, ['portrait', 'landscape'] as const);
  if (orientation) out.orientation = orientation;
  if (raw.customPaperCm && typeof raw.customPaperCm === 'object') {
    const c = raw.customPaperCm as Record<string, unknown>;
    const widthCm = num(c.widthCm, 1, 200);
    const heightCm = num(c.heightCm, 1, 200);
    if (widthCm && heightCm) out.customPaperCm = { widthCm, heightCm };
  } else if (raw.customPaperCm === null) out.customPaperCm = null;
  const marginCm = num(raw.marginCm, 0, 20);
  if (marginCm !== undefined) out.marginCm = marginCm;
  const gutterCm = num(raw.gutterCm, 0, 10);
  if (gutterCm !== undefined) out.gutterCm = gutterCm;
  const gutterPosition = oneOf(raw.gutterPosition, ['left', 'top'] as const);
  if (gutterPosition) out.gutterPosition = gutterPosition;
  if (raw.columns && typeof raw.columns === 'object') {
    out.columns = normalizeColumns(raw.columns);
  }
  if (raw.lineNumbers && typeof raw.lineNumbers === 'object') {
    out.lineNumbers = normalizeLineNumbers(raw.lineNumbers);
  }
  const verticalAlign = oneOf(raw.verticalAlign, ['top', 'center', 'justified', 'bottom'] as const);
  if (verticalAlign) out.verticalAlign = verticalAlign;
  const headerDistanceCm = num(raw.headerDistanceCm, 0, 10);
  if (headerDistanceCm !== undefined) out.headerDistanceCm = headerDistanceCm;
  const footerDistanceCm = num(raw.footerDistanceCm, 0, 10);
  if (footerDistanceCm !== undefined) out.footerDistanceCm = footerDistanceCm;
  if (raw.headerFooter && typeof raw.headerFooter === 'object') {
    out.headerFooter = normalizeHeaderFooter(raw.headerFooter);
  }
  const footnotePlacement = oneOf(raw.footnotePlacement, [
    'page',
    'section-end',
    'document-end',
  ] as const);
  if (footnotePlacement) out.footnotePlacement = footnotePlacement;
  const endnotePlacement = oneOf(raw.endnotePlacement, ['section-end', 'document-end'] as const);
  if (endnotePlacement) out.endnotePlacement = endnotePlacement;
  return out;
}

export function normalizeStartType(value: unknown): SectionStartType {
  return oneOf(value, SECTION_START_TYPES) ?? 'next-page';
}

export interface DocumentSection {
  index: number;
  /** How this section starts; section 0 always 'next-page' (document start). */
  startType: SectionStartType;
  /** Top-level block range [fromBlock, toBlock) this section covers. */
  fromBlock: number;
  toBlock: number;
  /** Index of the break node ending this section, null for the final one. */
  breakBlock: number | null;
  properties: SectionProperties;
  /** Base setup with this section's overrides applied. */
  effectiveSetup: PageSetup;
  /** Header/footer after Link-to-Previous resolution. */
  effectiveHeaderFooter: HeaderFooterConfig;
  /** This section's own config (page numbering never inherits via link). */
  ownHeaderFooter: HeaderFooterConfig;
  linkedToPrevious: boolean;
}

function blocks(doc: unknown): TiptapNode[] {
  const content = (doc as TiptapNode | null)?.content;
  return Array.isArray(content) ? content : [];
}

function withDoc(doc: unknown, content: TiptapNode[]): TiptapNode {
  const base = doc && typeof doc === 'object' ? (doc as TiptapNode) : { type: 'doc' };
  return { ...base, type: 'doc', content };
}

function applyProperties(base: PageSetup, props: SectionProperties): PageSetup {
  const { footnotePlacement: _f, endnotePlacement: _e, ...setupProps } = props;
  return { ...base, ...omitUndefined(setupProps) };
}

/**
 * Collect sections from the document JSON. A sectionBreak node ends
 * the current section and carries its properties; its startType says
 * how the following section starts. The final section's properties
 * come from the document PageSetup.
 */
export function collectSections(doc: unknown, baseSetup: PageSetup): DocumentSection[] {
  const content = blocks(doc);
  const sections: DocumentSection[] = [];
  let fromBlock = 0;
  let startType: SectionStartType = 'next-page';
  let previousHeaderFooter: HeaderFooterConfig | null = null;

  const push = (
    toBlock: number,
    breakBlock: number | null,
    properties: SectionProperties,
    sectionStart: SectionStartType,
  ) => {
    const effectiveSetup = applyProperties(baseSetup, properties);
    const own = normalizeHeaderFooter(
      properties.headerFooter ?? effectiveSetup.headerFooter,
      effectiveSetup,
    );
    // No stored config = Word's default Link to Previous; an explicit
    // config links only when its flag says so. The final section's
    // config is the document setup's, governed by its flag.
    const hasOwnConfig = properties.headerFooter !== undefined || breakBlock === null;
    const linked =
      sections.length > 0 && previousHeaderFooter !== null && (!hasOwnConfig || own.linkToPrevious);
    const effectiveHeaderFooter = linked ? (previousHeaderFooter as HeaderFooterConfig) : own;
    sections.push({
      index: sections.length,
      startType: sectionStart,
      fromBlock,
      toBlock,
      breakBlock,
      properties,
      effectiveSetup,
      effectiveHeaderFooter,
      ownHeaderFooter: own,
      linkedToPrevious: linked,
    });
    previousHeaderFooter = effectiveHeaderFooter;
  };

  content.forEach((node, i) => {
    if (node?.type !== 'sectionBreak') return;
    const attrs = node.attrs ?? {};
    push(i, i, normalizeSectionProperties(attrs.properties), startType);
    startType = normalizeStartType(attrs.startType);
    fromBlock = i + 1;
  });
  push(content.length, null, {}, startType);
  return sections;
}

/** Insert a section break before top-level block `atBlock` (clamped). */
export function insertSectionBreak(
  doc: unknown,
  atBlock: number,
  startType: SectionStartType,
  properties: SectionProperties = {},
): TiptapNode {
  const content = [...blocks(doc)];
  const at = Math.min(content.length, Math.max(0, Math.round(atBlock) || 0));
  content.splice(at, 0, {
    type: 'sectionBreak',
    attrs: {
      startType: normalizeStartType(startType),
      properties: normalizeSectionProperties(properties),
    },
  });
  return withDoc(doc, content);
}

function breakPositions(content: TiptapNode[]): number[] {
  const out: number[] = [];
  content.forEach((node, i) => {
    if (node?.type === 'sectionBreak') out.push(i);
  });
  return out;
}

/**
 * Delete the nth section break (Word semantics): the two sections
 * merge and the preceding text takes the following section's
 * formatting — i.e. the break and its stored properties go away, the
 * following section's properties now govern the merged section.
 */
export function deleteSectionBreak(doc: unknown, breakIndex: number): TiptapNode {
  const content = [...blocks(doc)];
  const at = breakPositions(content)[breakIndex];
  if (at === undefined) return withDoc(doc, content);
  content.splice(at, 1);
  return withDoc(doc, content);
}

/** Change how the section after the nth break starts; content unmoved. */
export function setSectionStartType(
  doc: unknown,
  breakIndex: number,
  startType: SectionStartType,
): TiptapNode {
  const content = [...blocks(doc)];
  const at = breakPositions(content)[breakIndex];
  if (at === undefined) return withDoc(doc, content);
  const node = content[at] as TiptapNode;
  content[at] = {
    ...node,
    attrs: { ...node.attrs, startType: normalizeStartType(startType) },
  };
  return withDoc(doc, content);
}

/** Patch the properties stored on the nth break (its section). */
export function patchSectionProperties(
  doc: unknown,
  breakIndex: number,
  patch: SectionProperties,
): TiptapNode {
  const content = [...blocks(doc)];
  const at = breakPositions(content)[breakIndex];
  if (at === undefined) return withDoc(doc, content);
  const node = content[at] as TiptapNode;
  const current = normalizeSectionProperties(node.attrs?.properties);
  content[at] = {
    ...node,
    attrs: {
      ...node.attrs,
      properties: normalizeSectionProperties({ ...current, ...patch }),
    },
  };
  return withDoc(doc, content);
}

/**
 * Link/unlink the section after the nth break to the previous
 * section's header/footer. Unlinking copies the inherited config in
 * (Word behaviour); linking drops back to inheritance.
 */
export function setLinkToPrevious(
  doc: unknown,
  baseSetup: PageSetup,
  breakIndex: number,
  linked: boolean,
): TiptapNode {
  const sections = collectSections(doc, baseSetup);
  const target = sections[breakIndex + 1];
  if (!target) return withDoc(doc, blocks(doc));
  const inherited = sections[breakIndex]?.effectiveHeaderFooter;
  const config: HeaderFooterConfig = linked
    ? { ...target.effectiveHeaderFooter, linkToPrevious: true }
    : {
        ...(inherited ?? target.effectiveHeaderFooter),
        linkToPrevious: false,
      };
  if (target.breakBlock !== null) {
    return patchSectionProperties(doc, breakIndex + 1, { headerFooter: config });
  }
  // Final section: its properties live on the document PageSetup, so
  // the caller writes `config` there; the document JSON is unchanged.
  return withDoc(doc, blocks(doc));
}

export interface SectionNumbering {
  index: number;
  /** Physical pages consumed, including any parity filler page. */
  fillerPages: number;
  firstDisplayed: number;
  lastDisplayed: number;
  format: HeaderFooterConfig['pageNumber']['format'];
  restarted: boolean;
}

/**
 * Resolve displayed page numbers per section given each section's
 * physical page count. Restart (startAt) or continue; even/odd
 * section starts insert a filler page when parity requires it.
 */
export function resolvePageNumbering(
  sections: DocumentSection[],
  pagesPerSection: number[],
): SectionNumbering[] {
  const out: SectionNumbering[] = [];
  let physical = 0;
  let nextDisplayed = 1;
  sections.forEach((section, i) => {
    const pages = Math.max(0, Math.round(pagesPerSection[i] ?? 0));
    let fillerPages = 0;
    if (i > 0 && (section.startType === 'even-page' || section.startType === 'odd-page')) {
      const firstPhysical = physical + 1;
      const wantEven = section.startType === 'even-page';
      if ((firstPhysical % 2 === 0) !== wantEven) fillerPages = 1;
    }
    physical += fillerPages;
    const settings = section.ownHeaderFooter.pageNumber;
    const restarted = settings.startAt !== null;
    const firstDisplayed = restarted ? (settings.startAt as number) : nextDisplayed;
    const lastDisplayed = pages > 0 ? firstDisplayed + pages - 1 : firstDisplayed;
    out.push({
      index: i,
      fillerPages,
      firstDisplayed,
      lastDisplayed,
      format: settings.format,
      restarted,
    });
    physical += pages;
    nextDisplayed = lastDisplayed + 1;
  });
  return out;
}

/** Typst clause that opens a section (setup + start break). */
export function sectionTypstClause(section: DocumentSection): string {
  const setup = section.effectiveSetup;
  const paper = setup.customPaperCm ?? CONTRACT_PAPER_CM[setup.paper];
  const landscape = setup.orientation === 'landscape';
  const width = landscape ? paper.heightCm : paper.widthCm;
  const height = landscape ? paper.widthCm : paper.heightCm;
  const columns = normalizeColumns(setup.columns).count;
  const lines = [`#set page(width: ${width}cm, height: ${height}cm, margin: ${setup.marginCm}cm)`];
  if (columns > 1) lines.push(`#columns(${columns})`);
  if (section.index > 0) {
    if (section.startType === 'next-page') lines.push('#pagebreak()');
    else if (section.startType === 'even-page') lines.push('#pagebreak(to: "even")');
    else if (section.startType === 'odd-page') lines.push('#pagebreak(to: "odd")');
    // continuous: no break; column change above balances at the break.
  }
  return lines.join('\n');
}

const TWIPS_PER_CM = 567;
const DOCX_TYPE: Record<SectionStartType, string> = {
  'next-page': 'nextPage',
  continuous: 'continuous',
  'even-page': 'evenPage',
  'odd-page': 'oddPage',
};
const DOCX_FORMAT: Record<string, string> = {
  decimal: 'decimal',
  'roman-lower': 'lowerRoman',
  'roman-upper': 'upperRoman',
  'letter-lower': 'lowerLetter',
  'letter-upper': 'upperLetter',
};

/** docx sectPr XML for a section (round-trips via parseSectPrXml). */
export function sectPrXml(section: DocumentSection): string {
  const setup = section.effectiveSetup;
  const paper = setup.customPaperCm ?? CONTRACT_PAPER_CM[setup.paper];
  const landscape = setup.orientation === 'landscape';
  const w = Math.round((landscape ? paper.heightCm : paper.widthCm) * TWIPS_PER_CM);
  const h = Math.round((landscape ? paper.widthCm : paper.heightCm) * TWIPS_PER_CM);
  const margin = Math.round(setup.marginCm * TWIPS_PER_CM);
  const header = Math.round((setup.headerDistanceCm ?? 1.25) * TWIPS_PER_CM);
  const footer = Math.round((setup.footerDistanceCm ?? 1.25) * TWIPS_PER_CM);
  const gutter = Math.round((setup.gutterCm ?? 0) * TWIPS_PER_CM);
  const columns = normalizeColumns(setup.columns);
  const config = section.effectiveHeaderFooter;
  const pageNumber = config.pageNumber;
  const parts = [
    `<w:type w:val="${DOCX_TYPE[section.startType]}"/>`,
    `<w:pgSz w:w="${w}" w:h="${h}"${landscape ? ' w:orient="landscape"' : ''}/>`,
    `<w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}" w:header="${header}" w:footer="${footer}" w:gutter="${gutter}"/>`,
    `<w:cols w:num="${columns.count}" w:space="${Math.round(columns.spacingCm * TWIPS_PER_CM)}"${columns.lineBetween ? ' w:sep="1"' : ''}/>`,
    `<w:pgNumType w:fmt="${DOCX_FORMAT[pageNumber.format]}"${pageNumber.startAt !== null ? ` w:start="${pageNumber.startAt}"` : ''}/>`,
  ];
  if (config.differentFirstPage) parts.push('<w:titlePg/>');
  const lineNumbers = normalizeLineNumbers(setup.lineNumbers);
  if (lineNumbers.mode !== 'none') {
    const restart =
      lineNumbers.mode === 'restart-page'
        ? 'newPage'
        : lineNumbers.mode === 'restart-section'
          ? 'newSection'
          : 'continuous';
    parts.push(
      `<w:lnNumType w:countBy="${lineNumbers.countBy}" w:start="${lineNumbers.startAt}" w:distance="${Math.round(lineNumbers.distanceCm * TWIPS_PER_CM)}" w:restart="${restart}"/>`,
    );
  }
  if (setup.verticalAlign && setup.verticalAlign !== 'top') {
    const vAlign = setup.verticalAlign === 'justified' ? 'both' : setup.verticalAlign;
    parts.push(`<w:vAlign w:val="${vAlign}"/>`);
  }
  return `<w:sectPr>${parts.join('')}</w:sectPr>`;
}

function attr(xml: string, tag: string, name: string): string | null {
  const match = new RegExp(`<w:${tag}\\b[^>]*\\bw:${name}="([^"]*)"`).exec(xml);
  return match ? (match[1] as string) : null;
}

/** Parse docx sectPr XML back into start type + section properties. */
export function parseSectPrXml(xml: string): {
  startType: SectionStartType;
  properties: SectionProperties;
} {
  const type = attr(xml, 'type', 'val');
  const startType =
    (Object.entries(DOCX_TYPE).find(([, v]) => v === type)?.[0] as SectionStartType) ?? 'next-page';
  const properties: SectionProperties = {};
  const pgW = Number(attr(xml, 'pgSz', 'w'));
  const pgH = Number(attr(xml, 'pgSz', 'h'));
  if (pgW > 0 && pgH > 0) {
    const orient = attr(xml, 'pgSz', 'orient');
    properties.orientation = orient === 'landscape' ? 'landscape' : 'portrait';
    const widthCm = (orient === 'landscape' ? pgH : pgW) / TWIPS_PER_CM;
    const heightCm = (orient === 'landscape' ? pgW : pgH) / TWIPS_PER_CM;
    const known = (
      Object.entries(CONTRACT_PAPER_CM) as Array<
        [PageSetup['paper'], { widthCm: number; heightCm: number }]
      >
    ).find(
      ([, size]) =>
        Math.abs(size.widthCm - widthCm) < 0.1 && Math.abs(size.heightCm - heightCm) < 0.1,
    );
    if (known) properties.paper = known[0];
    else properties.customPaperCm = { widthCm, heightCm };
  }
  const margin = Number(attr(xml, 'pgMar', 'top'));
  if (margin > 0) properties.marginCm = margin / TWIPS_PER_CM;
  const header = Number(attr(xml, 'pgMar', 'header'));
  if (header > 0) properties.headerDistanceCm = header / TWIPS_PER_CM;
  const footer = Number(attr(xml, 'pgMar', 'footer'));
  if (footer > 0) properties.footerDistanceCm = footer / TWIPS_PER_CM;
  const gutter = Number(attr(xml, 'pgMar', 'gutter'));
  if (gutter > 0) properties.gutterCm = gutter / TWIPS_PER_CM;
  const cols = Number(attr(xml, 'cols', 'num'));
  if (cols > 0) {
    properties.columns = normalizeColumns({
      count: cols,
      spacingCm: Number(attr(xml, 'cols', 'space')) / TWIPS_PER_CM || undefined,
      lineBetween: attr(xml, 'cols', 'sep') === '1',
    });
  }
  const fmt = attr(xml, 'pgNumType', 'fmt');
  const start = attr(xml, 'pgNumType', 'start');
  const titlePg = /<w:titlePg\b/.test(xml);
  if (fmt || start || titlePg) {
    const format =
      (Object.entries(DOCX_FORMAT).find(([, v]) => v === fmt)?.[0] as
        | HeaderFooterConfig['pageNumber']['format']
        | undefined) ?? 'decimal';
    const config = normalizeHeaderFooter(null);
    config.differentFirstPage = titlePg;
    config.pageNumber = {
      ...config.pageNumber,
      format,
      startAt: start ? Math.max(1, Math.round(Number(start)) || 1) : null,
    };
    properties.headerFooter = config;
  }
  return { startType, properties: normalizeSectionProperties(properties) };
}

/** Master-document subdocument ops (§12); junk-tolerant list model. */
export function normalizeSubdocuments(value: unknown): SubdocumentEntry[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: SubdocumentEntry[] = [];
  for (const entry of value.slice(0, 200)) {
    if (!entry || typeof entry !== 'object') continue;
    const raw = entry as Record<string, unknown>;
    const path = typeof raw.path === 'string' ? raw.path.slice(0, 500) : '';
    const id = typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 64) : `sub-${out.length + 1}`;
    if (!path || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      path,
      title: typeof raw.title === 'string' ? raw.title.slice(0, 200) : path,
      expanded: raw.expanded !== false,
      locked: raw.locked === true,
    });
  }
  return out;
}

export type SubdocumentOp =
  | { kind: 'insert'; path: string; title?: string; at?: number }
  | { kind: 'expand' | 'collapse' | 'lock' | 'unlock' | 'remove'; id: string }
  | { kind: 'merge'; ids: string[] }
  | { kind: 'split'; id: string; paths: string[] }
  | { kind: 'relink'; id: string; path: string };

export function applySubdocumentOp(
  list: SubdocumentEntry[],
  op: SubdocumentOp,
): SubdocumentEntry[] {
  const entries = normalizeSubdocuments(list);
  switch (op.kind) {
    case 'insert': {
      const at = Math.min(entries.length, Math.max(0, op.at ?? entries.length));
      entries.splice(at, 0, {
        id: `sub-${entries.length + 1}-${op.path.length}`,
        path: op.path.slice(0, 500),
        title: (op.title ?? op.path).slice(0, 200),
        expanded: true,
        locked: false,
      });
      return normalizeSubdocuments(entries);
    }
    case 'expand':
    case 'collapse':
    case 'lock':
    case 'unlock':
      return entries.map((entry) =>
        entry.id === op.id
          ? {
              ...entry,
              expanded:
                op.kind === 'expand' ? true : op.kind === 'collapse' ? false : entry.expanded,
              locked: op.kind === 'lock' ? true : op.kind === 'unlock' ? false : entry.locked,
            }
          : entry,
      );
    case 'remove':
      return entries.filter((entry) => entry.id !== op.id || entry.locked);
    case 'merge': {
      const merging = entries.filter((entry) => op.ids.includes(entry.id));
      if (merging.length < 2) return entries;
      const first = merging[0] as SubdocumentEntry;
      const merged: SubdocumentEntry = {
        ...first,
        title: merging
          .map((entry) => entry.title)
          .join(' + ')
          .slice(0, 200),
        locked: merging.some((entry) => entry.locked),
      };
      let placed = false;
      return entries.flatMap((entry) => {
        if (!op.ids.includes(entry.id)) return [entry];
        if (placed) return [];
        placed = true;
        return [merged];
      });
    }
    case 'split': {
      const target = entries.find((entry) => entry.id === op.id);
      if (!target || target.locked || op.paths.length < 2) return entries;
      return entries.flatMap((entry) =>
        entry.id !== op.id
          ? [entry]
          : op.paths.slice(0, 50).map((path, i) => ({
              id: `${entry.id}-${i + 1}`,
              path: path.slice(0, 500),
              title: path.slice(0, 200),
              expanded: entry.expanded,
              locked: false,
            })),
      );
    }
    case 'relink':
      return entries.map((entry) =>
        entry.id === op.id ? { ...entry, path: op.path.slice(0, 500) } : entry,
      );
  }
}

export interface BalancedColumn {
  /** Block indexes (relative to the balanced run) in this column. */
  blocks: number[];
  height: number;
}

export interface ColumnBalance {
  columnCount: number;
  columns: BalancedColumn[];
  /** Height of the tallest column after balancing. */
  balancedHeight: number;
  /** Tallest minus shortest non-empty column height. */
  imbalance: number;
}

interface ColumnBlock {
  height: number;
  columnBreakBefore: boolean;
  keepWithNext: boolean;
}

function normalizeColumnBlock(value: unknown): ColumnBlock {
  if (typeof value === 'number') {
    return {
      height: Number.isFinite(value) ? Math.min(10000, Math.max(0, value)) : 1,
      columnBreakBefore: false,
      keepWithNext: false,
    };
  }
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const measured = typeof raw.height === 'number' ? raw.height : raw.lines;
  return {
    height:
      typeof measured === 'number' && Number.isFinite(measured)
        ? Math.min(10000, Math.max(0, measured))
        : 1,
    columnBreakBefore: raw.columnBreakBefore === true,
    keepWithNext: raw.keepWithNext === true,
  };
}

/**
 * Balance a run of blocks across columns the way Word does at a
 * continuous section break (§12): contiguous columns, the tallest
 * column as short as possible, ties resolved toward fuller earlier
 * columns. A manual column break (`columnBreakBefore`) always starts
 * a new column — extra columns are added when breaks outnumber the
 * section's column count — and `keepWithNext` blocks are not left
 * last in a column unless a manual break forces it. Heights are in
 * any consistent unit (lines, cm, px); junk measures count as 1.
 */
export function balanceColumns(blocks: readonly unknown[], columnCount: unknown): ColumnBalance {
  const items = blocks.slice(0, 500).map(normalizeColumnBlock);
  const forced = items.filter((item, i) => i > 0 && item.columnBreakBefore).length;
  const count = Math.max(
    1,
    forced + 1,
    Math.min(12, Math.round(typeof columnCount === 'number' ? columnCount : 1) || 1),
  );
  if (items.length === 0) {
    return {
      columnCount: count,
      columns: Array.from({ length: count }, () => ({ blocks: [], height: 0 })),
      balancedHeight: 0,
      imbalance: 0,
    };
  }
  const prefix = [0];
  for (const item of items) prefix.push((prefix[prefix.length - 1] as number) + item.height);
  // A column [from, to) is legal when no manual break falls inside it
  // and its last block is not kept with the next (manual break wins).
  const legal = (from: number, to: number): boolean => {
    for (let i = from + 1; i < to; i++) if (items[i]?.columnBreakBefore) return false;
    if (to < items.length && items[to - 1]?.keepWithNext && !items[to]?.columnBreakBefore)
      return false;
    return true;
  };
  interface State {
    max: number;
    sumSq: number;
    from: number;
    prev: State | null;
  }
  // dp[c][i]: Pareto frontier for the first i blocks in c columns.
  let dp: Array<State[] | null> = Array.from({ length: items.length + 1 }, () => null);
  dp[0] = [{ max: 0, sumSq: 0, from: 0, prev: null }];
  for (let c = 1; c <= count; c++) {
    const next: Array<State[] | null> = Array.from({ length: items.length + 1 }, () => null);
    for (let to = 0; to <= items.length; to++) {
      const frontier: State[] = [];
      // Descending `from`: fuller earlier columns are seen first and
      // win exact ties (equal candidates never replace an incumbent).
      for (let from = to; from >= 0; from--) {
        const prevStates = dp[from];
        if (!prevStates || (from < to && !legal(from, to))) continue;
        const height = (prefix[to] as number) - (prefix[from] as number);
        for (const prev of prevStates) {
          const candidate: State = {
            max: Math.max(prev.max, height),
            sumSq: prev.sumSq + height * height,
            from,
            prev,
          };
          if (frontier.some((s) => s.max <= candidate.max && s.sumSq <= candidate.sumSq)) continue;
          for (let i = frontier.length - 1; i >= 0; i--) {
            const s = frontier[i] as State;
            if (candidate.max <= s.max && candidate.sumSq <= s.sumSq) frontier.splice(i, 1);
          }
          frontier.push(candidate);
        }
      }
      next[to] = frontier.length > 0 ? frontier : null;
    }
    dp = next;
  }
  const finals = dp[items.length] ?? [];
  // Tallest column first, then least squared height; exact ties keep
  // the incumbent, which the descending `from` scan made the fuller
  // earlier column.
  const best = finals.reduce<State | null>(
    (winner, s) =>
      !winner || s.max < winner.max || (s.max === winner.max && s.sumSq < winner.sumSq)
        ? s
        : winner,
    null,
  );
  const ranges: Array<[number, number]> = [];
  let state: State | null = best;
  let to = items.length;
  while (state && state.prev) {
    ranges.unshift([state.from, to]);
    to = state.from;
    state = state.prev;
  }
  while (ranges.length < count) ranges.push([items.length, items.length]);
  const columns = ranges.map(([from, end]) => ({
    blocks: Array.from({ length: end - from }, (_, i) => from + i),
    height: (prefix[end] as number) - (prefix[from] as number),
  }));
  const heights = columns.filter((c) => c.blocks.length > 0).map((c) => c.height);
  return {
    columnCount: count,
    columns,
    balancedHeight: heights.length > 0 ? Math.max(...heights) : 0,
    imbalance: heights.length > 1 ? Math.max(...heights) - Math.min(...heights) : 0,
  };
}

export interface SectionColumnPlan {
  index: number;
  columnCount: number;
  /** Word balances only where a continuous break (or the document
   * end) closes a multi-column section; other sections fill first. */
  balanced: boolean;
  /** Columns of top-level block indexes for this section. */
  columns: BalancedColumn[];
  balancedHeight: number;
  imbalance: number;
}

/**
 * Per-section column plan for a document (§6 columns per section +
 * §12 continuous balancing). `blockHeights` is indexed by top-level
 * block (number, or `{ height | lines, columnBreakBefore,
 * keepWithNext }`); manual column breaks and keep-with-next are also
 * read from block attrs. Balanced sections partition their blocks
 * with `balanceColumns`; unbalanced multi-column sections fill
 * columns in order up to `columnCapacity` (one flowing column when
 * no capacity is supplied).
 */
export function planSectionColumns(
  doc: unknown,
  baseSetup: PageSetup,
  blockHeights: readonly unknown[] = [],
  columnCapacity?: number,
): SectionColumnPlan[] {
  const sections = collectSections(doc, baseSetup);
  const content = blocks(doc);
  return sections.map((section, i) => {
    const columnCount = normalizeColumns(section.effectiveSetup.columns).count;
    const next = sections[i + 1];
    const balanced = columnCount > 1 && (!next || next.startType === 'continuous');
    const run: ColumnBlock[] = [];
    for (let b = section.fromBlock; b < section.toBlock; b++) {
      const measured = normalizeColumnBlock(blockHeights[b]);
      const attrs = content[b]?.attrs ?? {};
      run.push({
        height: measured.height,
        columnBreakBefore: measured.columnBreakBefore || attrs.columnBreakBefore === true,
        keepWithNext: measured.keepWithNext || attrs.keepWithNext === true,
      });
    }
    const offset = (balance: ColumnBalance): BalancedColumn[] =>
      balance.columns.map((column) => ({
        blocks: column.blocks.map((b) => b + section.fromBlock),
        height: column.height,
      }));
    if (balanced) {
      const balance = balanceColumns(run, columnCount);
      return {
        index: i,
        columnCount,
        balanced,
        columns: offset(balance),
        balancedHeight: balance.balancedHeight,
        imbalance: balance.imbalance,
      };
    }
    const capacity =
      typeof columnCapacity === 'number' && Number.isFinite(columnCapacity) && columnCapacity > 0
        ? columnCapacity
        : null;
    const columns: BalancedColumn[] = [{ blocks: [], height: 0 }];
    run.forEach((item, j) => {
      let column = columns[columns.length - 1] as BalancedColumn;
      const overflows =
        capacity !== null && column.blocks.length > 0 && column.height + item.height > capacity;
      if (j > 0 && (item.columnBreakBefore || overflows)) {
        column = { blocks: [], height: 0 };
        columns.push(column);
      }
      column.blocks.push(section.fromBlock + j);
      column.height += item.height;
    });
    const heights = columns.filter((c) => c.blocks.length > 0).map((c) => c.height);
    return {
      index: i,
      columnCount,
      balanced,
      columns,
      balancedHeight: heights.length > 0 ? Math.max(...heights) : 0,
      imbalance: heights.length > 1 ? Math.max(...heights) - Math.min(...heights) : 0,
    };
  });
}

export const SECTION_CATALOGUE = SECTION_START_TYPES.map((startType) => ({
  startType,
  label:
    startType === 'next-page'
      ? 'Next Page'
      : startType === 'continuous'
        ? 'Continuous'
        : startType === 'even-page'
          ? 'Even Page'
          : 'Odd Page',
}));
