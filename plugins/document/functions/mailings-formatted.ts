import {
  DEFAULT_PAGE_SETUP,
  type HeaderFooterConfig,
  type PageSetup,
  type SectionProperties,
  type SectionStartType,
  type TiptapNode,
} from '@dockflow/lib/document-types';
import { normalizeHeaderFooter, withHeaderFooter } from './header-footer';
import {
  addressBlock,
  greetingLine,
  matchFields,
  normalizeRecipientTable,
  type RecipientTable,
} from './mailings';
import { collectSections, normalizeSectionProperties, normalizeStartType } from './sections';

/**
 * Document §8 Mailings — merge to a new document preserving formatting
 * and sections per record (.agents/requirements/document.md §8,
 * "Merge to new document preserves formatting/sections per record").
 *
 * The main document is Tiptap JSON. Each included recipient gets a deep
 * copy of it with merge fields («Field» / {{Field}}, «AddressBlock»,
 * «GreetingLine», «MergeRecord») substituted in place: the substituted
 * text keeps the marks of the run the placeholder starts in, a
 * placeholder split across runs (Word does this whenever formatting
 * changes mid-field) still resolves, and multi-line values become
 * hard breaks inside the same paragraph. Paragraph/heading attrs,
 * table structure, images and every other node pass through untouched
 * apart from per-record id uniquification (bookmarks/anchors must not
 * collide between record copies) and placeholder substitution inside
 * string attrs (link hrefs, image alt text).
 *
 * Record copies are joined by section breaks, so each record is its
 * own section run: the template's internal section breaks keep their
 * properties, every section's effective header/footer (Link-to-Previous
 * resolved against the template, then unlinked) is stamped explicitly
 * with merge fields rendered for that record, and the separator break
 * carries the template final section's page setup explicitly — the
 * merged document's own PageSetup governs only the last record, whose
 * header/footer is rendered for that record. Page-number restart
 * settings are preserved as authored, never invented.
 *
 * Pure and junk-tolerant like the rest of the mailings engine: unknown
 * fields, an empty template and a table with no included records are
 * named issues, never silent drops. Panel wiring and saving the merged
 * document to a file remain separate checklist work.
 */

export interface FormattedMergeOptions {
  /** Canonical-field mapping; defaults to matchFields(table.fields). */
  mapping?: Record<string, string | null>;
  /** How each record after the first starts. Default 'next-page'. */
  sectionStart?: SectionStartType;
  /**
   * Word's "suppress blank lines when address fields are empty": a
   * paragraph/heading whose only content was merge fields that all
   * rendered empty is removed. Default true.
   */
  suppressBlankLines?: boolean;
  /** Keep «Unknown» placeholders verbatim instead of removing them. */
  keepUnknownFields?: boolean;
  /** Main document page setup; the merged setup is returned. */
  pageSetup?: PageSetup;
}

export interface FormattedMergeIssue {
  /** Recipient index, or -1 for template/table-level issues. */
  index: number;
  code: string;
  field?: string;
  message: string;
}

export interface FormattedMergeRecord {
  index: number;
  recordNumber: number;
  /** Top-level block range [fromBlock, toBlock) in the merged document. */
  fromBlock: number;
  toBlock: number;
  /** Sections this record occupies (template sections, preserved). */
  sections: number;
}

export interface FormattedMergeResult {
  document: TiptapNode;
  /** Merged page setup (last record's header/footer), null if none given. */
  pageSetup: PageSetup | null;
  records: FormattedMergeRecord[];
  /** Excluded recipient indexes, in table order. */
  skipped: number[];
  issues: FormattedMergeIssue[];
  /** Placeholder names found in the template, sorted, de-duplicated. */
  fieldsUsed: string[];
}

const PLACEHOLDER = /«([^»]+)»|\{\{([^}]+)\}\}/g;
const MAX_DEPTH = 40;
const MAX_NODES_PER_RECORD = 20_000;
const ID_ATTRS = ['id', 'anchorId', 'bookmarkId'];

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

interface RenderContext {
  record: Record<string, string>;
  mapping: Record<string, string | null>;
  recordNumber: number;
  index: number;
  keepUnknownFields: boolean;
  suppressBlankLines: boolean;
  issues: FormattedMergeIssue[];
  seenIssues: Set<string>;
  nodes: number;
  truncated: boolean;
}

function issue(ctx: RenderContext, code: string, message: string, field?: string): void {
  const key = `${ctx.index}|${code}|${field ?? ''}`;
  if (ctx.seenIssues.has(key)) return;
  ctx.seenIssues.add(key);
  ctx.issues.push(
    field ? { index: ctx.index, code, field, message } : { index: ctx.index, code, message },
  );
}

/** Resolve one placeholder name; null = unknown field. */
function resolveField(name: string, ctx: RenderContext): string | null {
  const folded = fold(name);
  if (folded === 'addressblock') return addressBlock(ctx.record, ctx.mapping);
  if (folded === 'greetingline') return greetingLine(ctx.record, ctx.mapping);
  if (folded === 'mergerecord') return String(ctx.recordNumber);
  if (ctx.record[name] !== undefined) return ctx.record[name] as string;
  const found = Object.keys(ctx.record).find((key) => fold(key) === folded);
  return found ? (ctx.record[found] as string) : null;
}

/** Substitute placeholders in a plain string (attrs, header/footer zones). */
function renderString(text: string, ctx: RenderContext): string {
  return text.replace(PLACEHOLDER, (whole, a?: string, b?: string) => {
    const name = (a ?? b ?? '').trim();
    const value = resolveField(name, ctx);
    if (value === null) {
      issue(ctx, 'unknown-field', `Merge field "${name}" is not in the recipient table.`, name);
      return ctx.keepUnknownFields ? whole : '';
    }
    return value;
  });
}

type Mark = NonNullable<TiptapNode['marks']>[number];

function cloneMarks(marks: TiptapNode['marks'], ctx: RenderContext): Mark[] | undefined {
  if (!Array.isArray(marks)) return undefined;
  return marks
    .filter((mark) => mark && typeof mark.type === 'string')
    .map((mark) => {
      const out: Mark = { type: mark.type };
      if (mark.attrs && typeof mark.attrs === 'object') {
        out.attrs = renderAttrs(mark.attrs, ctx);
      }
      return out;
    });
}

function renderAttrs(attrs: Record<string, unknown>, ctx: RenderContext): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(attrs)) {
    if (typeof value === 'string') {
      let next = renderString(value, ctx);
      // Internal anchors point at this record's uniquified ids.
      if (key === 'href' && next.startsWith('#') && ctx.recordNumber > 1) {
        next = `${next}--r${ctx.recordNumber}`;
      }
      if (ID_ATTRS.includes(key) && next && ctx.recordNumber > 1) {
        next = `${next}--r${ctx.recordNumber}`;
      }
      out[key] = next;
    } else if (Array.isArray(value)) {
      out[key] = value.map((item) => (typeof item === 'string' ? renderString(item, ctx) : item));
    } else {
      out[key] = value;
    }
  }
  return out;
}

function textNode(text: string, marks: Mark[] | undefined): TiptapNode {
  const node: TiptapNode = { type: 'text', text };
  if (marks?.length) node.marks = marks;
  return node;
}

/**
 * Render a run of consecutive text nodes as one string so a placeholder
 * split across runs resolves; literal text keeps each run's own marks,
 * substituted text takes the marks of the run the placeholder starts
 * in, and newlines in a value become hard breaks.
 */
function renderTextRun(nodes: TiptapNode[], ctx: RenderContext): TiptapNode[] {
  const joined = nodes.map((node) => node.text ?? '').join('');
  if (!joined.includes('«') && !joined.includes('{{')) {
    return nodes.map((node) => textNode(node.text ?? '', cloneMarks(node.marks, ctx)));
  }
  const starts: number[] = [];
  let offset = 0;
  for (const node of nodes) {
    starts.push(offset);
    offset += (node.text ?? '').length;
  }
  const marksAt = (pos: number): Mark[] | undefined => {
    let owner = nodes[0] as TiptapNode;
    nodes.forEach((node, i) => {
      if ((starts[i] as number) <= pos) owner = node;
    });
    return cloneMarks(owner.marks, ctx);
  };
  const out: TiptapNode[] = [];
  const pushLiteral = (from: number, to: number) => {
    let pos = from;
    while (pos < to) {
      let ownerIndex = 0;
      nodes.forEach((_node, i) => {
        if ((starts[i] as number) <= pos) ownerIndex = i;
      });
      const ownerEnd = (starts[ownerIndex] as number) + (nodes[ownerIndex]?.text ?? '').length;
      const end = Math.min(to, ownerEnd);
      if (end > pos) out.push(textNode(joined.slice(pos, end), marksAt(pos)));
      pos = end;
    }
  };
  const pushValue = (value: string, marks: Mark[] | undefined) => {
    value.split('\n').forEach((line, i) => {
      if (i > 0) out.push({ type: 'hardBreak' });
      if (line) out.push(textNode(line, marks));
    });
  };
  let cursor = 0;
  for (const match of joined.matchAll(PLACEHOLDER)) {
    const at = match.index;
    pushLiteral(cursor, at);
    const name = (match[1] ?? match[2] ?? '').trim();
    const value = resolveField(name, ctx);
    if (value === null) {
      issue(ctx, 'unknown-field', `Merge field "${name}" is not in the recipient table.`, name);
      if (ctx.keepUnknownFields) pushValue(match[0], marksAt(at));
    } else {
      pushValue(value, marksAt(at));
    }
    cursor = at + match[0].length;
  }
  pushLiteral(cursor, joined.length);
  return out;
}

interface RenderedNode {
  node: TiptapNode;
  /** Paragraph/heading that rendered blank from fields only. */
  suppressible: boolean;
}

function renderChildren(children: TiptapNode[], ctx: RenderContext, depth: number): TiptapNode[] {
  const rendered: TiptapNode[] = [];
  let i = 0;
  while (i < children.length) {
    const child = children[i] as TiptapNode;
    if (child?.type === 'text') {
      const run: TiptapNode[] = [];
      while (i < children.length && (children[i] as TiptapNode)?.type === 'text') {
        run.push(children[i] as TiptapNode);
        i++;
      }
      rendered.push(...renderTextRun(run, ctx));
    } else {
      const done = renderNode(child, ctx, depth + 1);
      if (done && !(done.suppressible && ctx.suppressBlankLines)) rendered.push(done.node);
      i++;
    }
  }
  return rendered;
}

function isSuppressible(source: TiptapNode, rendered: TiptapNode[]): boolean {
  if (source.type !== 'paragraph' && source.type !== 'heading') return false;
  const originalText = (source.content ?? [])
    .map((child) => (child?.type === 'text' ? (child.text ?? '') : ''))
    .join('');
  const renderedText = rendered
    .map((child) => (child.type === 'text' ? (child.text ?? '') : ''))
    .join('');
  return (
    /«[^»]+»|\{\{[^}]+\}\}/.test(originalText) &&
    originalText.replace(PLACEHOLDER, '').trim() === '' &&
    renderedText.trim() === ''
  );
}

function renderNode(raw: unknown, ctx: RenderContext, depth: number): RenderedNode | null {
  if (!raw || typeof raw !== 'object' || depth > MAX_DEPTH) return null;
  const source = raw as TiptapNode;
  if (typeof source.type !== 'string' || !source.type) return null;
  ctx.nodes++;
  if (ctx.nodes > MAX_NODES_PER_RECORD) {
    if (!ctx.truncated) {
      ctx.truncated = true;
      issue(
        ctx,
        'template-truncated',
        `Template exceeds ${MAX_NODES_PER_RECORD} nodes per record; the rest was dropped.`,
      );
    }
    return null;
  }
  const node: TiptapNode = { type: source.type };
  if (source.attrs && typeof source.attrs === 'object') {
    node.attrs = renderAttrs(source.attrs, ctx);
  }
  const marks = cloneMarks(source.marks, ctx);
  if (marks) node.marks = marks;
  if (typeof source.text === 'string') node.text = source.text;

  const children = Array.isArray(source.content) ? source.content : null;
  if (!children) return { node, suppressible: false };

  const rendered = renderChildren(children, ctx, depth);
  if (
    rendered.length === 0 &&
    (source.type === 'tableCell' || source.type === 'tableHeader' || source.type === 'listItem')
  ) {
    rendered.push({ type: 'paragraph' });
  }
  node.content = rendered;
  const suppressible = isSuppressible(source, rendered);
  return { node, suppressible };
}

function renderZones<T extends object>(value: T, ctx: RenderContext): T {
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'string') out[key] = renderString(entry, ctx);
    else if (entry && typeof entry === 'object') out[key] = renderZones(entry, ctx);
    else out[key] = entry;
  }
  return out as T;
}

/** Effective header/footer for a record: rendered, explicitly unlinked. */
function recordHeaderFooter(config: HeaderFooterConfig, ctx: RenderContext): HeaderFooterConfig {
  const rendered = renderZones(normalizeHeaderFooter(config), ctx);
  return { ...rendered, linkToPrevious: false };
}

/** Explicit section properties equivalent to a page setup. */
function propertiesFromSetup(setup: PageSetup): SectionProperties {
  const props: SectionProperties = {
    paper: setup.paper,
    marginCm: setup.marginCm,
  };
  if (setup.orientation) props.orientation = setup.orientation;
  if (setup.customPaperCm !== undefined)
    props.customPaperCm = setup.customPaperCm ? { ...setup.customPaperCm } : null;
  if (setup.gutterCm !== undefined) props.gutterCm = setup.gutterCm;
  if (setup.gutterPosition) props.gutterPosition = setup.gutterPosition;
  if (setup.columns) props.columns = { ...setup.columns, widthsCm: [...setup.columns.widthsCm] };
  if (setup.lineNumbers) props.lineNumbers = { ...setup.lineNumbers };
  if (setup.verticalAlign) props.verticalAlign = setup.verticalAlign;
  if (setup.headerDistanceCm !== undefined) props.headerDistanceCm = setup.headerDistanceCm;
  if (setup.footerDistanceCm !== undefined) props.footerDistanceCm = setup.footerDistanceCm;
  return props;
}

/** Placeholder names used anywhere in the template document, sorted. */
export function formattedMergeFields(template: unknown): string[] {
  const names = new Set<string>();
  const walk = (value: unknown, depth: number): void => {
    if (!value || typeof value !== 'object' || depth > MAX_DEPTH) return;
    if (Array.isArray(value)) {
      // A placeholder split across consecutive text runs still counts.
      let run = '';
      const flush = () => {
        for (const match of run.matchAll(PLACEHOLDER)) {
          names.add((match[1] ?? match[2] ?? '').trim());
        }
        run = '';
      };
      for (const item of value) {
        const node = item as TiptapNode | null;
        if (node && typeof node === 'object' && node.type === 'text') {
          run += node.text ?? '';
        } else flush();
        walk(item, depth + 1);
      }
      flush();
      return;
    }
    for (const entry of Object.values(value)) {
      if (typeof entry === 'string') {
        for (const match of entry.matchAll(PLACEHOLDER)) {
          names.add((match[1] ?? match[2] ?? '').trim());
        }
      } else walk(entry, depth + 1);
    }
  };
  walk(template, 0);
  return [...names].filter(Boolean).sort((a, b) => a.localeCompare(b));
}

/** Plain-text projection: hard breaks/blocks as newlines, sections as form feeds. */
export function formattedDocumentText(doc: unknown): string {
  const parts: string[] = [];
  const walk = (raw: unknown, depth: number): void => {
    if (!raw || typeof raw !== 'object' || depth > MAX_DEPTH) return;
    const node = raw as TiptapNode;
    if (node.type === 'text') parts.push(node.text ?? '');
    else if (node.type === 'hardBreak') parts.push('\n');
    else if (node.type === 'sectionBreak') parts.push('\f');
    if (Array.isArray(node.content))
      node.content.forEach((child) => {
        walk(child, depth + 1);
      });
    if (['paragraph', 'heading', 'listItem', 'tableRow'].includes(node.type)) parts.push('\n');
  };
  walk(doc, 0);
  return parts
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function mergeToFormattedDocument(
  template: unknown,
  table: RecipientTable,
  options: FormattedMergeOptions = {},
): FormattedMergeResult {
  const normalized = normalizeRecipientTable(table);
  const mapping = options.mapping ?? matchFields(normalized.fields);
  const baseSetup = options.pageSetup ?? DEFAULT_PAGE_SETUP;
  const sectionStart = normalizeStartType(options.sectionStart ?? 'next-page');
  const issues: FormattedMergeIssue[] = [];
  const fieldsUsed = formattedMergeFields(template);

  const templateBlocks =
    template && typeof template === 'object' && Array.isArray((template as TiptapNode).content)
      ? ((template as TiptapNode).content as TiptapNode[])
      : [];
  if (templateBlocks.length === 0) {
    issues.push({
      index: -1,
      code: 'empty-template',
      message: 'The main document has no content to merge.',
    });
  }
  const included = normalized.records
    .map((record, index) => ({ record, index }))
    .filter(({ index }) => normalized.included[index]);
  const skipped = normalized.records
    .map((_, index) => index)
    .filter((index) => !normalized.included[index]);
  if (included.length === 0) {
    issues.push({
      index: -1,
      code: 'no-included-records',
      message: 'No recipients are included in the merge.',
    });
  }

  // Template sections with Link-to-Previous resolved once; each record
  // copy stamps these effective configs explicitly so copies never
  // inherit a neighbouring record's header/footer.
  const templateSections = collectSections({ type: 'doc', content: templateBlocks }, baseSetup);
  const finalSection = templateSections[templateSections.length - 1];

  const content: TiptapNode[] = [];
  const records: FormattedMergeRecord[] = [];
  let lastCtx: RenderContext | null = null;

  included.forEach(({ record, index }, position) => {
    const recordNumber = position + 1;
    const ctx: RenderContext = {
      record,
      mapping,
      recordNumber,
      index,
      keepUnknownFields: options.keepUnknownFields === true,
      suppressBlankLines: options.suppressBlankLines !== false,
      issues,
      seenIssues: new Set(),
      nodes: 0,
      truncated: false,
    };
    lastCtx = ctx;
    const fromBlock = content.length;
    let breakIndex = 0;
    for (const block of templateBlocks) {
      if (block?.type === 'sectionBreak') {
        const section = templateSections[breakIndex];
        breakIndex++;
        content.push({
          type: 'sectionBreak',
          attrs: {
            startType: normalizeStartType(block.attrs?.startType),
            properties: {
              ...normalizeSectionProperties(block.attrs?.properties),
              ...(section
                ? { headerFooter: recordHeaderFooter(section.effectiveHeaderFooter, ctx) }
                : {}),
            },
          },
        });
        continue;
      }
      const done = renderNode(block, ctx, 0);
      if (done && !(done.suppressible && ctx.suppressBlankLines)) content.push(done.node);
    }
    records.push({
      index,
      recordNumber,
      fromBlock,
      toBlock: content.length,
      sections: templateSections.length,
    });
    if (position < included.length - 1 && finalSection) {
      content.push({
        type: 'sectionBreak',
        attrs: {
          startType: sectionStart,
          properties: {
            ...propertiesFromSetup(finalSection.effectiveSetup),
            headerFooter: recordHeaderFooter(finalSection.effectiveHeaderFooter, ctx),
          },
        },
      });
    }
  });

  let pageSetup: PageSetup | null = null;
  if (options.pageSetup) {
    pageSetup = { ...options.pageSetup };
    if (lastCtx && finalSection) {
      pageSetup = withHeaderFooter(
        options.pageSetup,
        recordHeaderFooter(finalSection.effectiveHeaderFooter, lastCtx),
      );
    }
  }

  return {
    document: { type: 'doc', content },
    pageSetup,
    records,
    skipped,
    issues,
    fieldsUsed,
  };
}
