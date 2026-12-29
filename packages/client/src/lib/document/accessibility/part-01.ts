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

export const RULE_BY_ID = new Map(A11Y_RULES.map((rule) => [rule.id, rule]));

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

export interface DocMark {
  type?: string;
  attrs?: Record<string, unknown>;
}

export interface DocNode {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  text?: string;
  marks?: DocMark[];
}

export function asNode(doc: unknown): DocNode {
  return doc && typeof doc === 'object' ? (doc as DocNode) : {};
}

export function topBlocks(doc: unknown): DocNode[] {
  const root = asNode(doc);
  return root.type === 'doc' ? (root.content ?? []) : [root];
}

export function nodeText(node: DocNode): string {
  if (typeof node.text === 'string') return node.text;
  return (node.content ?? []).map(nodeText).join('');
}

export interface WalkEntry {
  node: DocNode;
  path: number[];
  blockIndex: number;
}

export function walkDoc(doc: unknown): WalkEntry[] {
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

export function nodeAtPath(doc: unknown, path: number[]): DocNode | null {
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

export const ALT_NODE_KINDS: Record<string, AltTextKind> = {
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

export const MODEL_ATTR: Partial<Record<AltTextKind, string>> = {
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

export function modelOf(node: DocNode, kind: AltTextKind): Record<string, unknown> {
  const attr = MODEL_ATTR[kind];
  const model = attr ? node.attrs?.[attr] : undefined;
  return model && typeof model === 'object' ? (model as Record<string, unknown>) : {};
}

export function altOf(node: DocNode, kind: AltTextKind): AltText {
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

export function kindLabel(kind: AltTextKind): string {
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

export function fileNameOf(src: unknown): string {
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
        description: name[0]!.toUpperCase() + name.slice(1),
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
    const value = Number.parseInt(match[1] ?? '', 16);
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

export function headingLevel(block: DocNode): number {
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
    while (stack.length && stack[stack.length - 1]!.level >= level) stack.pop();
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
