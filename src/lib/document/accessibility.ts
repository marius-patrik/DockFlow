/**
 * Accessibility engine (Word parity §17): checker (errors/warnings/
 * tips with fix guidance), alt-text model over every object kind,
 * heading structure, reading order, table-header designation,
 * document title/language metadata, tagged-PDF structure manifest,
 * caption-track validation, screen-reader announcements and the
 * check-on-save/export gate. Pure and server-usable; contract
 * docs/plans/document-accessibility.md.
 */

export type A11ySeverity = 'error' | 'warning' | 'tip';

export interface A11yRule {
  id: string;
  severity: A11ySeverity;
  title: string;
  guidance: string;
}

export const A11Y_RULES: A11yRule[] = [
  {
    id: 'missing-alt-text',
    severity: 'error',
    title: 'Missing alt text',
    guidance:
      'Add a short description of the object, or mark it decorative if it carries no information.',
  },
  {
    id: 'alt-text-filename',
    severity: 'warning',
    title: 'Alt text looks like a file name',
    guidance: 'Describe what the object shows instead of naming the file it came from.',
  },
  {
    id: 'alt-text-long',
    severity: 'tip',
    title: 'Alt text is very long',
    guidance: 'Keep alt text under about 250 characters; move detail into the body text.',
  },
  {
    id: 'alt-text-redundant',
    severity: 'tip',
    title: 'Alt text repeats the object type',
    guidance: 'Screen readers announce the object type, so drop phrases like "image of".',
  },
  {
    id: 'missing-table-header',
    severity: 'error',
    title: 'Table has no header row',
    guidance: 'Designate the first row as a header row so columns are announced with each cell.',
  },
  {
    id: 'merged-cells',
    severity: 'warning',
    title: 'Merged or split table cells',
    guidance: 'Merged cells can confuse screen-reader table navigation; prefer a simple grid.',
  },
  {
    id: 'blank-table-row-column',
    severity: 'warning',
    title: 'Blank table row or column',
    guidance: 'Remove empty rows and columns used only for spacing; use paragraph spacing instead.',
  },
  {
    id: 'heading-order',
    severity: 'warning',
    title: 'Heading level skipped',
    guidance: 'Use heading levels in order (Heading 1, then 2, then 3) without skipping.',
  },
  {
    id: 'empty-heading',
    severity: 'warning',
    title: 'Empty heading',
    guidance: 'Give the heading text or change it back to body text.',
  },
  {
    id: 'no-headings',
    severity: 'tip',
    title: 'No headings',
    guidance: 'Headings let screen-reader users skim and jump through the document.',
  },
  {
    id: 'missing-title',
    severity: 'error',
    title: 'Missing document title',
    guidance: 'Set a document title; it is the first thing a screen reader announces.',
  },
  {
    id: 'missing-language',
    severity: 'warning',
    title: 'Missing or invalid document language',
    guidance: 'Set the document language so screen readers use the right pronunciation.',
  },
  {
    id: 'link-text',
    severity: 'warning',
    title: 'Link text is not descriptive',
    guidance: 'Make link text describe the destination instead of "click here" or a raw URL.',
  },
  {
    id: 'colour-contrast',
    severity: 'warning',
    title: 'Low colour contrast',
    guidance: 'Text needs a contrast ratio of at least 4.5:1 against its background.',
  },
  {
    id: 'repeated-blanks',
    severity: 'tip',
    title: 'Repeated blank characters',
    guidance: 'Replace runs of spaces, tabs or empty paragraphs with paragraph spacing or indents.',
  },
  {
    id: 'floating-object',
    severity: 'warning',
    title: 'Floating object',
    guidance: 'Floating objects may be read out of order; inline objects follow the text flow.',
  },
  {
    id: 'reading-order',
    severity: 'warning',
    title: 'Reading order may differ from visual order',
    guidance: 'Check the reading order list; anchored floating objects announce at their anchor.',
  },
  {
    id: 'missing-captions',
    severity: 'error',
    title: 'Embedded media has no captions',
    guidance: 'Add a caption track (WebVTT) so speech in the media is available as text.',
  },
];

const RULE_BY_ID = new Map(A11Y_RULES.map((rule) => [rule.id, rule]));

// --- metadata + settings ----------------------------------------------------

export interface A11yMetadata {
  title: string;
  language: string;
  author: string;
}

export interface A11ySettings {
  checkOnSave: boolean;
  checkOnExport: boolean;
  highContrast: boolean;
  announcements: boolean;
}

export const A11Y_LANGUAGES = [
  { tag: 'en', label: 'English' },
  { tag: 'en-GB', label: 'English (UK)' },
  { tag: 'en-US', label: 'English (US)' },
  { tag: 'cs', label: 'Čeština' },
  { tag: 'sk', label: 'Slovenčina' },
  { tag: 'de', label: 'Deutsch' },
  { tag: 'fr', label: 'Français' },
  { tag: 'es', label: 'Español' },
  { tag: 'pl', label: 'Polski' },
  { tag: 'hu', label: 'Magyar' },
  { tag: 'uk', label: 'Українська' },
] as const;

/** BCP-47-ish: primary subtag plus optional region/script subtags. */
export function isValidLanguageTag(tag: unknown): boolean {
  return typeof tag === 'string' && /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(tag.trim());
}

export function normalizeA11yMetadata(input: unknown): A11yMetadata {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const text = (value: unknown, cap: number) =>
    typeof value === 'string' ? value.trim().slice(0, cap) : '';
  return {
    title: text(raw.title, 300),
    language: text(raw.language, 35),
    author: text(raw.author, 200),
  };
}

export function normalizeA11ySettings(input: unknown): A11ySettings {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return {
    checkOnSave: raw.checkOnSave === true,
    checkOnExport: raw.checkOnExport === true,
    highContrast: raw.highContrast === true,
    announcements: raw.announcements !== false,
  };
}

// --- document JSON walking ----------------------------------------------------

interface DocMark {
  type?: string;
  attrs?: Record<string, unknown>;
}

interface DocNode {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  text?: string;
  marks?: DocMark[];
}

function asNode(doc: unknown): DocNode {
  return doc && typeof doc === 'object' ? (doc as DocNode) : {};
}

function topBlocks(doc: unknown): DocNode[] {
  const root = asNode(doc);
  return root.type === 'doc' ? (root.content ?? []) : [root];
}

export function nodeText(node: DocNode): string {
  if (typeof node.text === 'string') return node.text;
  return (node.content ?? []).map(nodeText).join('');
}

interface WalkEntry {
  node: DocNode;
  path: number[];
  blockIndex: number;
}

function walkDoc(doc: unknown): WalkEntry[] {
  const entries: WalkEntry[] = [];
  const visit = (node: DocNode, path: number[], blockIndex: number) => {
    entries.push({ node, path, blockIndex });
    (node.content ?? []).forEach((child, index) => {
      visit(child, [...path, index], blockIndex);
    });
  };
  topBlocks(doc).forEach((block, index) => {
    visit(block, [index], index);
  });
  return entries;
}

function nodeAtPath(doc: unknown, path: number[]): DocNode | null {
  let node: DocNode | undefined = { type: 'doc', content: topBlocks(doc) };
  for (const index of path) {
    node = node?.content?.[index];
    if (!node) return null;
  }
  return node;
}

// --- alt text -----------------------------------------------------------------

export type AltTextKind =
  | 'picture'
  | 'shape'
  | 'textbox'
  | 'chart'
  | 'smartart'
  | 'drawing'
  | 'table'
  | 'equation'
  | 'video'
  | 'audio'
  | 'model3d';

export interface AltText {
  title: string;
  description: string;
  decorative: boolean;
}

export interface AltTextTarget {
  index: number;
  kind: AltTextKind;
  label: string;
  path: number[];
  blockIndex: number;
  alt: AltText;
  floating: boolean;
  context: {
    fileName: string;
    chartTitle: string;
    seriesNames: string[];
    shapeText: string;
    equationSource: string;
    caption: string;
  };
}

const ALT_NODE_KINDS: Record<string, AltTextKind> = {
  image: 'picture',
  documentShape: 'shape',
  documentTextBox: 'textbox',
  documentChart: 'chart',
  documentSmartArt: 'smartart',
  documentDrawing: 'drawing',
  table: 'table',
  equation: 'equation',
  video: 'video',
  documentVideo: 'video',
  audio: 'audio',
  documentAudio: 'audio',
  documentModel3d: 'model3d',
  model3d: 'model3d',
};

const MODEL_ATTR: Partial<Record<AltTextKind, string>> = {
  shape: 'shape',
  textbox: 'shape',
  chart: 'chart',
  smartart: 'smartArt',
  drawing: 'drawing',
};

export function normalizeAltText(input: unknown): AltText {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return {
    title: typeof raw.title === 'string' ? raw.title.trim().slice(0, 200) : '',
    description: typeof raw.description === 'string' ? raw.description.trim().slice(0, 1000) : '',
    decorative: raw.decorative === true,
  };
}

function modelOf(node: DocNode, kind: AltTextKind): Record<string, unknown> {
  const attr = MODEL_ATTR[kind];
  const model = attr ? node.attrs?.[attr] : undefined;
  return model && typeof model === 'object' ? (model as Record<string, unknown>) : {};
}

function altOf(node: DocNode, kind: AltTextKind): AltText {
  const attrs = node.attrs ?? {};
  if (kind === 'picture') {
    const format = (
      attrs.pictureFormat && typeof attrs.pictureFormat === 'object' ? attrs.pictureFormat : {}
    ) as Record<string, unknown>;
    return normalizeAltText({
      title: format.altTitle ?? attrs.altTitle,
      description: format.altText ?? attrs.alt,
      decorative: format.decorative ?? attrs.decorative,
    });
  }
  const model = modelOf(node, kind);
  return normalizeAltText({
    title: model.altTitle ?? attrs.altTitle,
    description: model.altText ?? attrs.altText ?? attrs.alt,
    decorative: model.decorative ?? attrs.decorative,
  });
}

function kindLabel(kind: AltTextKind): string {
  const labels: Record<AltTextKind, string> = {
    picture: 'Picture',
    shape: 'Shape',
    textbox: 'Text box',
    chart: 'Chart',
    smartart: 'SmartArt',
    drawing: 'Ink drawing',
    table: 'Table',
    equation: 'Equation',
    video: 'Video',
    audio: 'Audio',
    model3d: '3D model',
  };
  return labels[kind];
}

function fileNameOf(src: unknown): string {
  if (typeof src !== 'string' || src.startsWith('data:')) return '';
  const clean = src.split(/[?#]/)[0] ?? '';
  return clean.split('/').pop() ?? '';
}

/** Every object that carries (or should carry) alt text, in document order. */
export function collectAltTextTargets(doc: unknown): AltTextTarget[] {
  const blocks = topBlocks(doc);
  const targets: AltTextTarget[] = [];
  const ordinals = new Map<AltTextKind, number>();
  for (const { node, path, blockIndex } of walkDoc(doc)) {
    const kind = node.type ? ALT_NODE_KINDS[node.type] : undefined;
    if (!kind) continue;
    const model = modelOf(node, kind);
    const resolvedKind: AltTextKind =
      kind === 'shape' && typeof model.text === 'string' && model.text ? 'textbox' : kind;
    const ordinal = (ordinals.get(resolvedKind) ?? 0) + 1;
    ordinals.set(resolvedKind, ordinal);
    const alt = altOf(node, resolvedKind);
    const series = Array.isArray(model.series) ? model.series : [];
    const nextBlock = blocks[blockIndex + 1];
    const caption =
      nextBlock && /caption/i.test(String(nextBlock.attrs?.styleId ?? ''))
        ? nodeText(nextBlock).trim()
        : '';
    const arrange = (
      node.attrs?.arrange && typeof node.attrs.arrange === 'object' ? node.attrs.arrange : {}
    ) as Record<string, unknown>;
    targets.push({
      index: targets.length,
      kind: resolvedKind,
      label:
        alt.title || alt.description
          ? `${kindLabel(resolvedKind)}: ${(alt.title || alt.description).slice(0, 40)}`
          : `${kindLabel(resolvedKind)} ${ordinal}`,
      path,
      blockIndex,
      alt,
      floating: typeof arrange.wrap === 'string' && arrange.wrap !== 'inline',
      context: {
        fileName: fileNameOf(node.attrs?.src),
        chartTitle: typeof model.title === 'string' ? model.title : '',
        seriesNames: series
          .map((entry) =>
            entry && typeof entry === 'object'
              ? String((entry as Record<string, unknown>).name ?? '')
              : '',
          )
          .filter(Boolean)
          .slice(0, 8),
        shapeText: typeof model.text === 'string' ? model.text.slice(0, 200) : '',
        equationSource:
          typeof node.attrs?.source === 'string' ? node.attrs.source.slice(0, 200) : '',
        caption: caption.slice(0, 300),
      },
    });
  }
  return targets;
}

/** Write alt text back to the node's own storage; returns a new doc. */
export function applyAltText(doc: unknown, path: number[], altInput: unknown): unknown {
  const alt = normalizeAltText(altInput);
  const clone = JSON.parse(JSON.stringify(asNode(doc))) as DocNode;
  const root: DocNode = clone.type === 'doc' ? clone : { type: 'doc', content: [clone] };
  const node = nodeAtPath(root, path);
  if (!node?.type) return doc;
  const kind = ALT_NODE_KINDS[node.type];
  if (!kind) return doc;
  node.attrs = { ...(node.attrs ?? {}) };
  if (kind === 'picture') {
    const format = (
      node.attrs.pictureFormat && typeof node.attrs.pictureFormat === 'object'
        ? node.attrs.pictureFormat
        : {}
    ) as Record<string, unknown>;
    node.attrs.pictureFormat = {
      ...format,
      altText: alt.description,
      altTitle: alt.title,
      decorative: alt.decorative,
    };
    node.attrs.alt = alt.decorative ? '' : alt.description;
    return root;
  }
  const modelAttr = MODEL_ATTR[kind];
  if (modelAttr) {
    const model = modelOf(node, kind);
    node.attrs[modelAttr] = {
      ...model,
      altText: alt.description,
      altTitle: alt.title,
      decorative: alt.decorative,
    };
    return root;
  }
  node.attrs.altText = alt.description;
  node.attrs.altTitle = alt.title;
  node.attrs.decorative = alt.decorative;
  return root;
}

export interface GeneratedAlt {
  description: string;
  confidence: 'high' | 'medium' | 'low';
  basis: string;
}

/**
 * Server-side description generation from the object's own data
 * (chart title/series, shape text, caption, file name, equation
 * source). A vision-model provider plugs into this same contract.
 */
export function generateAltDescription(target: {
  kind: AltTextKind;
  context?: Partial<AltTextTarget['context']>;
}): GeneratedAlt {
  const context = target.context ?? {};
  const caption = (context.caption ?? '').replace(/^figure\s*\d+\s*[:.-]\s*/i, '').trim();
  if (caption) return { description: caption, confidence: 'high', basis: 'caption' };
  if (target.kind === 'chart' && (context.chartTitle || context.seriesNames?.length)) {
    const series = context.seriesNames?.length ? ` Series: ${context.seriesNames.join(', ')}.` : '';
    return {
      description: `Chart${context.chartTitle ? `: ${context.chartTitle}` : ''}.${series}`.trim(),
      confidence: 'high',
      basis: 'chart-data',
    };
  }
  if (context.shapeText) {
    return { description: context.shapeText.trim(), confidence: 'high', basis: 'shape-text' };
  }
  if (target.kind === 'equation' && context.equationSource) {
    return {
      description: `Equation: ${context.equationSource.trim()}`,
      confidence: 'medium',
      basis: 'equation-source',
    };
  }
  if (context.fileName) {
    const name = context.fileName
      .replace(/\.[^.]+$/, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (name && !/^(img|dsc|pxl|screenshot|image|photo)\s*\d*$/i.test(name)) {
      return {
        description: name[0].toUpperCase() + name.slice(1),
        confidence: 'medium',
        basis: 'file-name',
      };
    }
  }
  return {
    description: `${kindLabel(target.kind)} — add a description of what it shows.`,
    confidence: 'low',
    basis: 'kind-only',
  };
}

// --- colour contrast ------------------------------------------------------------

/** WCAG contrast ratio between two #rrggbb colours (1..21). */
export function contrastRatio(foreground: string, background: string): number {
  const luminance = (hex: string): number | null => {
    const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
    if (!match) return null;
    const value = Number.parseInt(match[1], 16);
    const channel = (raw: number) => {
      const srgb = raw / 255;
      return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
    };
    return (
      0.2126 * channel((value >> 16) & 255) +
      0.7152 * channel((value >> 8) & 255) +
      0.0722 * channel(value & 255)
    );
  };
  const a = luminance(foreground);
  const b = luminance(background);
  if (a === null || b === null) return 21;
  const [lighter, darker] = a >= b ? [a, b] : [b, a];
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

// --- headings, reading order, structure -----------------------------------------

export interface HeadingEntry {
  blockIndex: number;
  level: number;
  text: string;
  children: HeadingEntry[];
}

function headingLevel(block: DocNode): number {
  if (block.type === 'heading') {
    return Math.min(9, Math.max(1, Number(block.attrs?.level) || 1));
  }
  const outline = block.attrs?.outlineLevel;
  return typeof outline === 'number' && outline > 0 ? Math.min(9, outline) : 0;
}

/** Nested heading structure for screen-reader navigation. */
export function headingTree(doc: unknown): HeadingEntry[] {
  const roots: HeadingEntry[] = [];
  const stack: HeadingEntry[] = [];
  topBlocks(doc).forEach((block, blockIndex) => {
    const level = headingLevel(block);
    if (!level) return;
    const entry: HeadingEntry = { blockIndex, level, text: nodeText(block).trim(), children: [] };
    while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
    const parent = stack[stack.length - 1];
    if (parent) parent.children.push(entry);
    else roots.push(entry);
    stack.push(entry);
  });
  return roots;
}

export interface ReadingOrderEntry {
  blockIndex: number;
  kind: 'heading' | 'text' | 'object' | 'table' | 'list';
  label: string;
  floating: boolean;
}

/** The sequence a screen reader announces: document order, decorative skipped. */
export function readingOrder(doc: unknown): ReadingOrderEntry[] {
  const targets = collectAltTextTargets(doc);
  const byBlock = new Map<number, AltTextTarget[]>();
  for (const target of targets) {
    const list = byBlock.get(target.blockIndex) ?? [];
    list.push(target);
    byBlock.set(target.blockIndex, list);
  }
  const entries: ReadingOrderEntry[] = [];
  topBlocks(doc).forEach((block, blockIndex) => {
    const level = headingLevel(block);
    const text = nodeText(block).trim();
    if (block.type === 'table') {
      const rows = (block.content ?? []).filter((row) => row.type === 'tableRow');
      const cols = rows[0]?.content?.length ?? 0;
      const header = rows[0] ? nodeText(rows[0]).trim() : '';
      entries.push({
        blockIndex,
        kind: 'table',
        label: `Table, ${rows.length} rows, ${cols} columns${header ? `: ${header.slice(0, 80)}` : ''}`,
        floating: false,
      });
    } else if (level) {
      entries.push({
        blockIndex,
        kind: 'heading',
        label: `Heading ${level}: ${text || '(empty)'}`,
        floating: false,
      });
    } else if (block.type === 'bulletList' || block.type === 'orderedList') {
      entries.push({
        blockIndex,
        kind: 'list',
        label: `List, ${(block.content ?? []).length} items`,
        floating: false,
      });
    } else if (text) {
      entries.push({ blockIndex, kind: 'text', label: text.slice(0, 160), floating: false });
    }
    for (const target of byBlock.get(blockIndex) ?? []) {
      if (target.kind === 'table' || target.alt.decorative) continue;
      entries.push({
        blockIndex,
        kind: 'object',
        label: `${kindLabel(target.kind)}: ${target.alt.description || target.alt.title || '(no alt text)'}`,
        floating: target.floating,
      });
    }
  });
  return entries;
}

/** Designate the first row of a table as its repeating header row. */
export function designateTableHeader(doc: unknown, tablePath: number[]): unknown {
  const clone = JSON.parse(JSON.stringify(asNode(doc))) as DocNode;
  const root: DocNode = clone.type === 'doc' ? clone : { type: 'doc', content: [clone] };
  const table = nodeAtPath(root, tablePath);
  if (table?.type !== 'table') return doc;
  table.attrs = { ...(table.attrs ?? {}), repeatHeaderRow: true };
  const firstRow = (table.content ?? []).find((row) => row.type === 'tableRow');
  if (firstRow) {
    firstRow.content = (firstRow.content ?? []).map((cell) =>
      cell.type === 'tableCell' ? { ...cell, type: 'tableHeader' } : cell,
    );
  }
  return root;
}

export interface StructureNode {
  tag: string;
  text?: string;
  alt?: string;
  lang?: string;
  children?: StructureNode[];
}

/** Tagged-PDF-ready structure manifest (Document/H/P/Figure/Table/…). */
export function structureTree(doc: unknown, metadataInput?: unknown): StructureNode {
  const metadata = normalizeA11yMetadata(metadataInput);
  const targets = new Map(
    collectAltTextTargets(doc).map((target) => [target.path.join('.'), target]),
  );
  const convert = (node: DocNode, path: number[]): StructureNode | null => {
    const level = headingLevel(node);
    if (level) return { tag: `H${level}`, text: nodeText(node).trim() };
    const kind = node.type ? ALT_NODE_KINDS[node.type] : undefined;
    if (kind && kind !== 'table') {
      const target = targets.get(path.join('.'));
      if (target?.alt.decorative) return { tag: 'Artifact' };
      return {
        tag: 'Figure',
        alt: target?.alt.description || target?.alt.title || '',
      };
    }
    if (node.type === 'table') {
      return {
        tag: 'Table',
        children: (node.content ?? [])
          .filter((row) => row.type === 'tableRow')
          .map((row) => ({
            tag: 'TR',
            children: (row.content ?? []).map((cell) => ({
              tag: cell.type === 'tableHeader' ? 'TH' : 'TD',
              text: nodeText(cell).trim(),
            })),
          })),
      };
    }
    if (node.type === 'bulletList' || node.type === 'orderedList') {
      return {
        tag: 'L',
        children: (node.content ?? []).map((item) => ({
          tag: 'LI',
          text: nodeText(item).trim(),
        })),
      };
    }
    const text = nodeText(node).trim();
    return text ? { tag: 'P', text } : null;
  };
  const children = topBlocks(doc)
    .map((block, index) => convert(block, [index]))
    .filter((node): node is StructureNode => node !== null);
  return {
    tag: 'Document',
    text: metadata.title,
    lang: metadata.language,
    children,
  };
}

// --- captions ---------------------------------------------------------------------

export interface CaptionCue {
  startSeconds: number;
  endSeconds: number;
  text: string;
}

function parseTimestamp(raw: string): number | null {
  const match = /^(?:(\d+):)?(\d{2}):(\d{2})\.(\d{3})$/.exec(raw.trim());
  if (!match) return null;
  return (
    Number(match[1] ?? 0) * 3600 +
    Number(match[2]) * 60 +
    Number(match[3]) +
    Number(match[4]) / 1000
  );
}

/** Parse a WebVTT caption track into cues (junk-tolerant). */
export function parseWebVtt(input: string): CaptionCue[] {
  const cues: CaptionCue[] = [];
  const blocks = String(input ?? '')
    .replace(/\r\n/g, '\n')
    .split(/\n\n+/);
  for (const block of blocks) {
    const lines = block.split('\n').filter((line) => line.trim());
    const timingAt = lines.findIndex((line) => line.includes('-->'));
    if (timingAt < 0) continue;
    const [startRaw, endRaw] = (lines[timingAt] ?? '').split('-->');
    const start = parseTimestamp(startRaw ?? '');
    const end = parseTimestamp((endRaw ?? '').trim().split(/\s+/)[0] ?? '');
    if (start === null || end === null) continue;
    cues.push({
      startSeconds: start,
      endSeconds: end,
      text: lines
        .slice(timingAt + 1)
        .join(' ')
        .replace(/<[^>]+>/g, '')
        .trim(),
    });
  }
  return cues;
}

export function validateCaptions(input: string, durationSeconds?: number) {
  const cues = parseWebVtt(input);
  const problems: string[] = [];
  if (!cues.length) problems.push('No caption cues found.');
  cues.forEach((cue, index) => {
    if (cue.endSeconds <= cue.startSeconds)
      problems.push(`Cue ${index + 1} ends before it starts.`);
    if (!cue.text) problems.push(`Cue ${index + 1} has no text.`);
    const previous = cues[index - 1];
    if (previous && cue.startSeconds < previous.startSeconds) {
      problems.push(`Cue ${index + 1} is out of order.`);
    }
  });
  const covered = cues.reduce(
    (total, cue) => total + Math.max(0, cue.endSeconds - cue.startSeconds),
    0,
  );
  const coveragePercent =
    durationSeconds && durationSeconds > 0
      ? Math.min(100, Math.round((covered / durationSeconds) * 100))
      : null;
  return { cues, problems, coveragePercent, valid: problems.length === 0 };
}

// --- announcements + gate -----------------------------------------------------------

export type AnnouncementEvent =
  | { kind: 'selection'; text: string }
  | { kind: 'formatting'; description: string }
  | { kind: 'comment'; author: string; text: string }
  | { kind: 'revision'; description: string }
  | { kind: 'field-result'; instruction: string; result: string }
  | { kind: 'check-complete'; errors: number; warnings: number; tips: number };

/** Screen-reader announcement text for editor events (aria-live). */
export function announcementFor(event: AnnouncementEvent): string {
  switch (event.kind) {
    case 'selection':
      return event.text.trim()
        ? `Selected: ${event.text.trim().slice(0, 120)}`
        : 'Selection cleared';
    case 'formatting':
      return `Formatting: ${event.description}`;
    case 'comment':
      return `Comment by ${event.author || 'unknown'}: ${event.text.slice(0, 160)}`;
    case 'revision':
      return `Revision: ${event.description}`;
    case 'field-result':
      return `Field ${event.instruction} updated: ${event.result.slice(0, 120)}`;
    case 'check-complete':
      return `Accessibility check complete: ${event.errors} errors, ${event.warnings} warnings, ${event.tips} tips.`;
  }
}

export interface A11yIssue {
  id: string;
  rule: string;
  severity: A11ySeverity;
  title: string;
  guidance: string;
  targetLabel: string;
  blockIndex: number;
  path: number[] | null;
}

export interface A11yReport {
  issues: A11yIssue[];
  summary: { errors: number; warnings: number; tips: number; score: number };
  metadata: A11yMetadata;
}

export function accessibilityGate(
  report: A11yReport,
  settingsInput: unknown,
  action: 'save' | 'export',
): { remind: boolean; message: string } {
  const settings = normalizeA11ySettings(settingsInput);
  const enabled = action === 'save' ? settings.checkOnSave : settings.checkOnExport;
  const { errors, warnings } = report.summary;
  if (!enabled || (errors === 0 && warnings === 0)) return { remind: false, message: '' };
  return {
    remind: true,
    message: `Accessibility: ${errors} errors and ${warnings} warnings before ${action === 'save' ? 'saving' : 'exporting'}.`,
  };
}

// --- checker -------------------------------------------------------------------------

const VAGUE_LINK_TEXT = new Set([
  'click here',
  'here',
  'link',
  'this',
  'more',
  'read more',
  'go',
  'info',
]);

export function checkAccessibility(doc: unknown, metadataInput?: unknown): A11yReport {
  const metadata = normalizeA11yMetadata(metadataInput);
  const issues: A11yIssue[] = [];
  let counter = 0;
  const add = (
    ruleId: string,
    targetLabel: string,
    blockIndex: number,
    path: number[] | null,
    detail?: string,
  ) => {
    const rule = RULE_BY_ID.get(ruleId);
    if (!rule) return;
    issues.push({
      id: `a11y-${++counter}`,
      rule: ruleId,
      severity: rule.severity,
      title: detail ? `${rule.title} — ${detail}` : rule.title,
      guidance: rule.guidance,
      targetLabel,
      blockIndex,
      path,
    });
  };

  if (!metadata.title) add('missing-title', 'Document', -1, null);
  if (!isValidLanguageTag(metadata.language)) add('missing-language', 'Document', -1, null);

  // Alt text + floating + captions.
  for (const target of collectAltTextTargets(doc)) {
    const { description, decorative } = target.alt;
    if (!decorative && !description && target.kind !== 'table') {
      add('missing-alt-text', target.label, target.blockIndex, target.path);
    }
    if (
      description &&
      (/\.(png|jpe?g|gif|svg|webp|bmp|tiff?)$/i.test(description) ||
        /^(img|dsc|pxl)[\s_-]?\d+/i.test(description))
    ) {
      add('alt-text-filename', target.label, target.blockIndex, target.path);
    }
    if (description.length > 250) {
      add(
        'alt-text-long',
        target.label,
        target.blockIndex,
        target.path,
        `${description.length} characters`,
      );
    }
    if (/^(image|picture|photo|graphic|chart) of\b/i.test(description)) {
      add('alt-text-redundant', target.label, target.blockIndex, target.path);
    }
    if (target.floating) {
      add('floating-object', target.label, target.blockIndex, target.path);
      add('reading-order', target.label, target.blockIndex, target.path);
    }
    if (target.kind === 'video' || target.kind === 'audio') {
      const node = nodeAtPath(doc, target.path);
      const captions = node?.attrs?.captions ?? node?.attrs?.captionTrack;
      if (typeof captions !== 'string' || !captions.trim()) {
        add('missing-captions', target.label, target.blockIndex, target.path);
      }
    }
  }

  // Headings.
  const blocks = topBlocks(doc);
  let previousLevel = 0;
  let headingCount = 0;
  blocks.forEach((block, blockIndex) => {
    const level = headingLevel(block);
    if (!level) return;
    headingCount += 1;
    if (!nodeText(block).trim()) add('empty-heading', `Heading ${level}`, blockIndex, [blockIndex]);
    if (previousLevel && level > previousLevel + 1) {
      add(
        'heading-order',
        `Heading ${level}: ${nodeText(block).trim().slice(0, 40)}`,
        blockIndex,
        [blockIndex],
        `follows Heading ${previousLevel}`,
      );
    }
    previousLevel = level;
  });
  if (!headingCount && blocks.filter((block) => nodeText(block).trim()).length >= 3) {
    add('no-headings', 'Document', -1, null);
  }

  // Tables, links, contrast, repeated blanks.
  let emptyRun = 0;
  blocks.forEach((block, blockIndex) => {
    const text = nodeText(block);
    if (block.type === 'paragraph' && !text.trim()) {
      emptyRun += 1;
      if (emptyRun === 3) add('repeated-blanks', 'Empty paragraphs', blockIndex, [blockIndex]);
    } else {
      emptyRun = 0;
    }
    if (/ {3,}|\t{2,}/.test(text)) {
      add('repeated-blanks', text.trim().slice(0, 40) || 'Paragraph', blockIndex, [blockIndex]);
    }
  });

  for (const { node, path, blockIndex } of walkDoc(doc)) {
    if (node.type === 'table') {
      const rows = (node.content ?? []).filter((row) => row.type === 'tableRow');
      const firstRow = rows[0];
      const hasHeader = (firstRow?.content ?? []).some((cell) => cell.type === 'tableHeader');
      if (rows.length > 1 && !hasHeader) {
        add('missing-table-header', 'Table', blockIndex, path);
      }
      let merged = false;
      rows.forEach((row, rowIndex) => {
        const cells = row.content ?? [];
        if (cells.length && cells.every((cell) => !nodeText(cell).trim())) {
          add('blank-table-row-column', 'Table', blockIndex, path, `row ${rowIndex + 1} is blank`);
        }
        for (const cell of cells) {
          if (Number(cell.attrs?.colspan) > 1 || Number(cell.attrs?.rowspan) > 1) merged = true;
        }
      });
      const columnCount = Math.max(0, ...rows.map((row) => (row.content ?? []).length));
      for (let column = 0; column < columnCount; column += 1) {
        const blank = rows.every((row) => {
          const cell = (row.content ?? [])[column];
          return !cell || !nodeText(cell).trim();
        });
        if (blank && rows.length > 1) {
          add('blank-table-row-column', 'Table', blockIndex, path, `column ${column + 1} is blank`);
        }
      }
      if (merged) add('merged-cells', 'Table', blockIndex, path);
    }
    if (typeof node.text === 'string') {
      for (const mark of node.marks ?? []) {
        if (mark.type === 'link') {
          const label = node.text.trim().toLowerCase();
          const href = String(mark.attrs?.href ?? '');
          if (!label || VAGUE_LINK_TEXT.has(label) || label === href.toLowerCase()) {
            add('link-text', node.text.trim() || href || 'Link', blockIndex, path);
          }
        }
      }
      const colour = (node.marks ?? []).find((mark) => mark.type === 'textStyle')?.attrs?.color;
      const highlight = (node.marks ?? []).find((mark) => mark.type === 'highlight')?.attrs?.color;
      if (typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour)) {
        const background =
          typeof highlight === 'string' && /^#[0-9a-f]{6}$/i.test(highlight)
            ? highlight
            : '#ffffff';
        const ratio = contrastRatio(colour, background);
        if (ratio < 4.5) {
          add(
            'colour-contrast',
            node.text.trim().slice(0, 40) || 'Text',
            blockIndex,
            path,
            `${ratio}:1`,
          );
        }
      }
    }
  }

  const summary = {
    errors: issues.filter((issue) => issue.severity === 'error').length,
    warnings: issues.filter((issue) => issue.severity === 'warning').length,
    tips: issues.filter((issue) => issue.severity === 'tip').length,
    score: 0,
  };
  summary.score = Math.max(0, 100 - summary.errors * 10 - summary.warnings * 4 - summary.tips);
  const severityRank: Record<A11ySeverity, number> = { error: 0, warning: 1, tip: 2 };
  issues.sort(
    (a, b) => severityRank[a.severity] - severityRank[b.severity] || a.blockIndex - b.blockIndex,
  );
  return { issues, summary, metadata };
}

export function accessibilityCatalogue() {
  return {
    rules: A11Y_RULES,
    languages: A11Y_LANGUAGES,
    altTextKinds: [
      'picture',
      'shape',
      'textbox',
      'chart',
      'smartart',
      'drawing',
      'table',
      'equation',
      'video',
      'audio',
      'model3d',
    ] as AltTextKind[],
    defaults: {
      metadata: normalizeA11yMetadata(null),
      settings: normalizeA11ySettings(null),
    },
  };
}
