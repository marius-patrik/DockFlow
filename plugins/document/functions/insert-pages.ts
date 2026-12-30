/**
 * Insert > Pages (Word parity §3): cover page gallery + building-block
 * properties, remove cover page, blank page. Pure engine shared by the
 * editor Insert bar, the server `document.insert.*` procedures
 * (auto-MCP) and the Typst serializer/parser — no tiptap imports, it
 * operates on plain Tiptap JSON blocks.
 *
 * A cover is ordinary editable blocks tagged with `coverField` +
 * `coverTemplate` attrs, so it stays machine-identifiable (properties
 * read-back, update, removal, Typst marker round-trip) without a
 * locked building-block region. Contract:
 * .agents/notes/requirements/document-insert-pages.md.
 */

export type CoverTemplateId = 'classic' | 'modern' | 'minimal' | 'report' | 'proposal' | 'academic';

export type CoverField = 'title' | 'subtitle' | 'author' | 'date' | 'company' | 'rule' | 'spacer';

export interface CoverProperties {
  title: string;
  subtitle: string;
  author: string;
  date: string;
  company: string;
}

export interface CoverTemplate {
  id: CoverTemplateId;
  /** Accent colour for the rule / title treatment. */
  accent: string;
  align: 'left' | 'center';
  titleSizePt: number;
  subtitleSizePt: number;
  /** Vertical space before the title block, pt. */
  topSpacePt: number;
  /** Where the accent rule sits relative to the title. */
  rule: 'above-title' | 'below-title' | 'below-subtitle' | 'none';
  /** Field order under the title block. */
  metaOrder: Array<'author' | 'date' | 'company'>;
  uppercaseTitle: boolean;
}

/** The cover gallery. Adding a design is a data entry here. */
export const COVER_TEMPLATES: CoverTemplate[] = [
  {
    id: 'classic',
    accent: '#1f3864',
    align: 'center',
    titleSizePt: 36,
    subtitleSizePt: 16,
    topSpacePt: 144,
    rule: 'below-subtitle',
    metaOrder: ['author', 'company', 'date'],
    uppercaseTitle: false,
  },
  {
    id: 'modern',
    accent: '#0f766e',
    align: 'left',
    titleSizePt: 40,
    subtitleSizePt: 16,
    topSpacePt: 96,
    rule: 'above-title',
    metaOrder: ['author', 'date', 'company'],
    uppercaseTitle: false,
  },
  {
    id: 'minimal',
    accent: '#525252',
    align: 'left',
    titleSizePt: 28,
    subtitleSizePt: 13,
    topSpacePt: 72,
    rule: 'none',
    metaOrder: ['author', 'date'],
    uppercaseTitle: false,
  },
  {
    id: 'report',
    accent: '#7c2d12',
    align: 'left',
    titleSizePt: 32,
    subtitleSizePt: 15,
    topSpacePt: 120,
    rule: 'below-title',
    metaOrder: ['company', 'author', 'date'],
    uppercaseTitle: true,
  },
  {
    id: 'proposal',
    accent: '#6d28d9',
    align: 'center',
    titleSizePt: 34,
    subtitleSizePt: 15,
    topSpacePt: 132,
    rule: 'below-subtitle',
    metaOrder: ['company', 'author', 'date'],
    uppercaseTitle: false,
  },
  {
    id: 'academic',
    accent: '#111827',
    align: 'center',
    titleSizePt: 24,
    subtitleSizePt: 14,
    topSpacePt: 108,
    rule: 'none',
    metaOrder: ['author', 'company', 'date'],
    uppercaseTitle: false,
  },
];

export function coverTemplate(id: unknown): CoverTemplate {
  return COVER_TEMPLATES.find((template) => template.id === id) ?? COVER_TEMPLATES[0]!;
}

const MAX_FIELD_LENGTH = 300;

function cleanField(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, MAX_FIELD_LENGTH) : '';
}

/**
 * Trust boundary for cover properties (form input, MCP input, stored
 * JSON): strings trimmed/capped, junk dropped. Empty title/date fall
 * back so a cover never renders blank building-block fields.
 */
export function normalizeCoverProperties(input: unknown, fallbackDate: string): CoverProperties {
  const raw = (input ?? {}) as Partial<Record<keyof CoverProperties, unknown>>;
  return {
    title: cleanField(raw.title) || 'Document title',
    subtitle: cleanField(raw.subtitle),
    author: cleanField(raw.author),
    date: cleanField(raw.date) || fallbackDate,
    company: cleanField(raw.company),
  };
}

/** Structural Tiptap JSON block (subset this engine reads/writes). */
export interface CoverBlock {
  type: string;
  attrs?: Record<string, unknown>;
  content?: Array<{
    type: string;
    text?: string | undefined;
    marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  }>;
}

function textBlock(
  template: CoverTemplate,
  field: CoverField,
  text: string,
  options: { sizePt: number; bold?: boolean; colour?: string; spaceBeforePt?: number },
): CoverBlock {
  const marks: NonNullable<CoverBlock['content']>[number]['marks'] = [
    { type: 'characterFormat', attrs: { fontSizePt: options.sizePt } },
  ];
  if (options.bold) marks.push({ type: 'bold' });
  if (options.colour) marks.push({ type: 'textColour', attrs: { color: options.colour } });
  return {
    type: field === 'title' ? 'heading' : 'paragraph',
    attrs: {
      ...(field === 'title' ? { level: 1 } : {}),
      coverField: field,
      coverTemplate: template.id,
      textAlign: template.align,
      ...(options.spaceBeforePt ? { spaceBeforePt: options.spaceBeforePt } : {}),
    },
    content: [{ type: 'text', text, marks }],
  };
}

function ruleBlock(template: CoverTemplate): CoverBlock {
  return {
    type: 'paragraph',
    attrs: {
      coverField: 'rule',
      coverTemplate: template.id,
      textAlign: template.align,
      spaceBeforePt: 12,
      spaceAfterPt: 12,
      borderPreset: 'bottom',
      borderColor: template.accent,
      borderWidthPt: 2.25,
      borderStyle: 'solid',
    },
    content: [],
  };
}

function spacerBlock(template: CoverTemplate, spaceBeforePt: number): CoverBlock {
  return {
    type: 'paragraph',
    attrs: { coverField: 'spacer', coverTemplate: template.id, spaceBeforePt },
    content: [],
  };
}

/**
 * Build the cover blocks for a template + properties. The trailing
 * empty paragraph carries `pageBreakBefore`, so body text starts on
 * page 2; it is tagged `spacer` so removal takes it with the cover.
 */
export function buildCoverPage(templateId: unknown, properties: CoverProperties): CoverBlock[] {
  const template = coverTemplate(templateId);
  const blocks: CoverBlock[] = [spacerBlock(template, template.topSpacePt)];
  if (template.rule === 'above-title') blocks.push(ruleBlock(template));
  blocks.push(
    textBlock(
      template,
      'title',
      template.uppercaseTitle ? properties.title.toUpperCase() : properties.title,
      { sizePt: template.titleSizePt, bold: true, colour: template.accent },
    ),
  );
  if (template.rule === 'below-title') blocks.push(ruleBlock(template));
  if (properties.subtitle) {
    blocks.push(
      textBlock(template, 'subtitle', properties.subtitle, {
        sizePt: template.subtitleSizePt,
        spaceBeforePt: 12,
      }),
    );
  }
  if (template.rule === 'below-subtitle') blocks.push(ruleBlock(template));
  let firstMeta = true;
  for (const field of template.metaOrder) {
    const value = properties[field];
    if (!value) continue;
    blocks.push(
      textBlock(template, field, value, {
        sizePt: field === 'company' ? 13 : 12,
        bold: field === 'company',
        spaceBeforePt: firstMeta ? 72 : 6,
      }),
    );
    firstMeta = false;
  }
  blocks.push({
    type: 'paragraph',
    attrs: { coverField: 'spacer', coverTemplate: template.id, pageBreakBefore: true },
    content: [],
  });
  return blocks;
}

/** Leading cover block run: [start, end) indexes, or null. */
export function coverPageRange(blocks: CoverBlock[]): { start: number; end: number } | null {
  let end = 0;
  while (end < blocks.length && typeof blocks[end]?.attrs?.coverField === 'string') {
    end += 1;
  }
  return end > 0 ? { start: 0, end } : null;
}

export function hasCoverPage(blocks: CoverBlock[]): boolean {
  return coverPageRange(blocks) !== null;
}

/** Drop the cover (incl. its page-break spacer); body untouched. */
export function removeCoverPage(blocks: CoverBlock[]): CoverBlock[] {
  const range = coverPageRange(blocks);
  if (!range) return blocks;
  const rest = blocks.slice(range.end);
  return rest.length ? rest : [{ type: 'paragraph', content: [] }];
}

function blockText(block: CoverBlock): string {
  return (block.content ?? []).map((child) => child.text ?? '').join('');
}

/** Read current building-block values back from an existing cover. */
export function coverPropertiesFromBlocks(
  blocks: CoverBlock[],
  fallbackDate: string,
): { templateId: CoverTemplateId; properties: CoverProperties } | null {
  const range = coverPageRange(blocks);
  if (!range) return null;
  const values: Partial<CoverProperties> = {};
  let templateId: CoverTemplateId = COVER_TEMPLATES[0]!.id;
  for (const block of blocks.slice(range.start, range.end)) {
    const field = block.attrs?.coverField;
    if (typeof block.attrs?.coverTemplate === 'string') {
      templateId = coverTemplate(block.attrs.coverTemplate).id;
    }
    if (
      field === 'title' ||
      field === 'subtitle' ||
      field === 'author' ||
      field === 'date' ||
      field === 'company'
    ) {
      values[field] = blockText(block);
    }
  }
  return { templateId, properties: normalizeCoverProperties(values, fallbackDate) };
}

/**
 * Rewrite cover field text in place (Word building-block property
 * update): template, alignment and formatting attrs are kept; fields
 * that gain/lose a value are rebuilt from the template so order and
 * spacing stay correct.
 */
export function applyCoverProperties(
  blocks: CoverBlock[],
  properties: CoverProperties,
): CoverBlock[] {
  const current = coverPropertiesFromBlocks(blocks, properties.date);
  if (!current) return blocks;
  const range = coverPageRange(blocks);
  if (!range) return blocks;
  return [...buildCoverPage(current.templateId, properties), ...blocks.slice(range.end)];
}

/**
 * Blank page: two empty page-break-before paragraphs. The first tops
 * the blank page, the second tops the page body text resumes on —
 * the same shape Word inserts (break, empty paragraph, break), and
 * each serialises to one Typst `#pagebreak()`.
 */
export function blankPageBlocks(): CoverBlock[] {
  return [
    { type: 'paragraph', attrs: { pageBreakBefore: true }, content: [] },
    { type: 'paragraph', attrs: { pageBreakBefore: true }, content: [] },
  ];
}
