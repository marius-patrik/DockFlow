/**
 * Word Insert > Text engine (parity §3): text boxes (gallery, draw,
 * formatting, linked chains with text flow), Quick Parts / Building
 * Blocks (AutoText, document properties, fields, organizer), WordArt
 * gallery + transforms, drop cap, signature line, date & time
 * formats, embedded objects and horizontal lines. Pure — shared by
 * the editor Text bar, the text-object node view and the server
 * document.insert.* procedures (auto-MCP).
 * Contract: docs/plans/document-insert-text.md.
 */

export const TEXT_OBJECT_KINDS = ['textbox', 'wordart', 'signature', 'object'] as const;
export type TextObjectKind = (typeof TEXT_OBJECT_KINDS)[number];

export const TEXT_BOX_FILL_KINDS = ['none', 'solid', 'gradient'] as const;
export const TEXT_BOX_OUTLINE_DASHES = ['solid', 'dashed', 'dotted', 'double'] as const;
export const TEXT_BOX_EFFECTS = [
  'none',
  'shadow',
  'glow',
  'soft-edge',
  'reflection',
  'bevel',
] as const;
export const TEXT_BOX_AUTOFIT = ['none', 'shape', 'text'] as const;
export const TEXT_BOX_WRAP = [
  'inline',
  'square',
  'tight',
  'through',
  'top-bottom',
  'behind',
  'in-front',
] as const;
export const TEXT_BOX_VERTICAL_ALIGN = ['top', 'middle', 'bottom'] as const;
export const WORDART_TRANSFORMS = [
  'none',
  'arch-up',
  'arch-down',
  'wave',
  'chevron',
  'circle',
  'triangle',
  'slant-up',
  'slant-down',
  'fade',
] as const;
export type WordArtTransform = (typeof WORDART_TRANSFORMS)[number];

export interface DocumentTextObject {
  id: string;
  kind: TextObjectKind;
  text: string;
  widthCm: number;
  heightCm: number;
  fillKind: (typeof TEXT_BOX_FILL_KINDS)[number];
  fill: string;
  gradientTo: string;
  outline: string;
  outlineWidthPt: number;
  outlineDash: (typeof TEXT_BOX_OUTLINE_DASHES)[number];
  effect: (typeof TEXT_BOX_EFFECTS)[number];
  columns: number;
  columnGapCm: number;
  marginTopCm: number;
  marginRightCm: number;
  marginBottomCm: number;
  marginLeftCm: number;
  autofit: (typeof TEXT_BOX_AUTOFIT)[number];
  wrap: (typeof TEXT_BOX_WRAP)[number];
  verticalAlign: (typeof TEXT_BOX_VERTICAL_ALIGN)[number];
  rotation: number;
  fontFamily: string;
  fontSizePt: number;
  bold: boolean;
  italic: boolean;
  textAlign: 'left' | 'center' | 'right' | 'justify';
  textColour: string;
  nextId: string | null;
  previousId: string | null;
  wordArtStyle: string;
  transform: WordArtTransform;
  letterSpacingPt: number;
  signerName: string;
  signerTitle: string;
  signerEmail: string;
  instructions: string;
  showDate: boolean;
  allowComments: boolean;
  signedName: string;
  signedAt: string | null;
  objectType: string;
  fileName: string;
  displayAsIcon: boolean;
  linkToFile: boolean;
  content: string;
}

const clamp = (value: unknown, fallback: number, min: number, max: number): number => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const text = (value: unknown, fallback: string, cap: number): string =>
  typeof value === 'string' ? value.slice(0, cap) : fallback;
const hex = (value: unknown, fallback: string): string =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;
const pick = <T extends readonly string[]>(value: unknown, options: T, fallback: T[number]) =>
  options.includes(value as T[number]) ? (value as T[number]) : fallback;
const slugId = (value: unknown, fallback: string): string => {
  const raw = typeof value === 'string' ? value : '';
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return slug || fallback;
};

let objectCounter = 0;
export function newTextObjectId(kind: TextObjectKind = 'textbox'): string {
  objectCounter += 1;
  return `${kind}-${Date.now().toString(36)}-${objectCounter}`;
}

export function normalizeTextObject(value: unknown): DocumentTextObject {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const kind = pick(raw.kind, TEXT_OBJECT_KINDS, 'textbox');
  return {
    id: slugId(raw.id, `${kind}-1`),
    kind,
    text: text(raw.text, kind === 'wordart' ? 'WordArt' : 'Text box', 20_000),
    widthCm: clamp(raw.widthCm, kind === 'wordart' ? 12 : 8, 0.5, 40),
    heightCm: clamp(raw.heightCm, kind === 'wordart' ? 3 : 4, 0.3, 40),
    fillKind: pick(raw.fillKind, TEXT_BOX_FILL_KINDS, kind === 'textbox' ? 'solid' : 'none'),
    fill: hex(raw.fill, '#ffffff'),
    gradientTo: hex(raw.gradientTo, '#dbeafe'),
    outline: hex(raw.outline, '#2f5597'),
    outlineWidthPt: clamp(raw.outlineWidthPt, 1, 0, 12),
    outlineDash: pick(raw.outlineDash, TEXT_BOX_OUTLINE_DASHES, 'solid'),
    effect: pick(raw.effect, TEXT_BOX_EFFECTS, 'none'),
    columns: Math.round(clamp(raw.columns, 1, 1, 4)),
    columnGapCm: clamp(raw.columnGapCm, 0.5, 0, 3),
    marginTopCm: clamp(raw.marginTopCm, 0.25, 0, 3),
    marginRightCm: clamp(raw.marginRightCm, 0.25, 0, 3),
    marginBottomCm: clamp(raw.marginBottomCm, 0.25, 0, 3),
    marginLeftCm: clamp(raw.marginLeftCm, 0.25, 0, 3),
    autofit: pick(raw.autofit, TEXT_BOX_AUTOFIT, 'none'),
    wrap: pick(raw.wrap, TEXT_BOX_WRAP, 'inline'),
    verticalAlign: pick(raw.verticalAlign, TEXT_BOX_VERTICAL_ALIGN, 'top'),
    rotation: clamp(raw.rotation, 0, -360, 360),
    fontFamily: text(raw.fontFamily, '', 100),
    fontSizePt: clamp(raw.fontSizePt, kind === 'wordart' ? 36 : 11, 6, 96),
    bold: raw.bold === true,
    italic: raw.italic === true,
    textAlign: pick(raw.textAlign, ['left', 'center', 'right', 'justify'] as const, 'left'),
    textColour: hex(raw.textColour, '#1f3864'),
    nextId: typeof raw.nextId === 'string' && raw.nextId ? slugId(raw.nextId, '') || null : null,
    previousId:
      typeof raw.previousId === 'string' && raw.previousId
        ? slugId(raw.previousId, '') || null
        : null,
    wordArtStyle: slugId(raw.wordArtStyle, 'blue-gradient'),
    transform: pick(raw.transform, WORDART_TRANSFORMS, 'none'),
    letterSpacingPt: clamp(raw.letterSpacingPt, 0, -2, 20),
    signerName: text(raw.signerName, '', 200),
    signerTitle: text(raw.signerTitle, '', 200),
    signerEmail: text(raw.signerEmail, '', 200),
    instructions: text(raw.instructions, '', 500),
    showDate: raw.showDate !== false,
    allowComments: raw.allowComments === true,
    signedName: text(raw.signedName, '', 200),
    signedAt:
      typeof raw.signedAt === 'string' && !Number.isNaN(Date.parse(raw.signedAt))
        ? new Date(raw.signedAt).toISOString()
        : null,
    objectType: slugId(raw.objectType, 'document'),
    fileName: text(raw.fileName, '', 300),
    displayAsIcon: raw.displayAsIcon === true,
    linkToFile: raw.linkToFile === true,
    content: text(raw.content, '', 50_000),
  };
}

export function defaultTextObject(kind: TextObjectKind = 'textbox'): DocumentTextObject {
  return normalizeTextObject({ id: newTextObjectId(kind), kind });
}

/* ---------------- Galleries ---------------- */

export interface TextBoxGalleryEntry {
  id: string;
  label: string;
  object: Partial<DocumentTextObject>;
}

export const TEXT_BOX_GALLERY: TextBoxGalleryEntry[] = [
  {
    id: 'simple',
    label: 'Simple text box',
    object: { text: 'Simple text box', fill: '#ffffff', outline: '#2f5597' },
  },
  {
    id: 'sidebar',
    label: 'Sidebar',
    object: {
      text: 'Sidebar\nAdd a short note here.',
      widthCm: 6,
      heightCm: 9,
      fill: '#ddebf7',
      outline: '#2f5597',
      effect: 'shadow',
    },
  },
  {
    id: 'quote',
    label: 'Quote',
    object: {
      text: '“A memorable quote.”',
      widthCm: 10,
      heightCm: 3,
      fillKind: 'none',
      outlineWidthPt: 0,
      italic: true,
      fontSizePt: 16,
      textAlign: 'center',
      textColour: '#404040',
    },
  },
  {
    id: 'title',
    label: 'Title',
    object: {
      text: 'Title',
      widthCm: 14,
      heightCm: 2,
      fillKind: 'gradient',
      fill: '#2f5597',
      gradientTo: '#5b9bd5',
      outlineWidthPt: 0,
      bold: true,
      fontSizePt: 24,
      textAlign: 'center',
      textColour: '#ffffff',
      verticalAlign: 'middle',
    },
  },
  {
    id: 'caption',
    label: 'Caption',
    object: {
      text: 'Figure 1: caption',
      widthCm: 10,
      heightCm: 1.2,
      fillKind: 'none',
      outlineWidthPt: 0,
      fontSizePt: 9,
      textAlign: 'center',
      textColour: '#595959',
    },
  },
  {
    id: 'callout',
    label: 'Callout',
    object: {
      text: 'Important!',
      widthCm: 6,
      heightCm: 2.5,
      fill: '#fff2cc',
      outline: '#bf8f00',
      effect: 'shadow',
      bold: true,
      textAlign: 'center',
      verticalAlign: 'middle',
    },
  },
  {
    id: 'two-column',
    label: 'Two columns',
    object: {
      text: 'Column text flows from the first column into the second as you type.',
      widthCm: 14,
      heightCm: 6,
      columns: 2,
      fill: '#f2f2f2',
      outline: '#a6a6a6',
    },
  },
];

export function applyTextBoxGallery(id: string): DocumentTextObject {
  const entry = TEXT_BOX_GALLERY.find((item) => item.id === id) ?? TEXT_BOX_GALLERY[0];
  return normalizeTextObject({ id: newTextObjectId('textbox'), kind: 'textbox', ...entry.object });
}

export interface WordArtStyle {
  id: string;
  label: string;
  object: Partial<DocumentTextObject>;
}

export const WORDART_GALLERY: WordArtStyle[] = [
  {
    id: 'blue-gradient',
    label: 'Blue gradient',
    object: { fillKind: 'gradient', fill: '#2f5597', gradientTo: '#5b9bd5', outline: '#1f3864' },
  },
  {
    id: 'orange-gradient',
    label: 'Orange gradient',
    object: { fillKind: 'gradient', fill: '#ed7d31', gradientTo: '#ffc000', outline: '#7b2d0e' },
  },
  {
    id: 'green-solid',
    label: 'Green solid',
    object: { fillKind: 'solid', fill: '#548235', gradientTo: '#548235', outline: '#375623' },
  },
  {
    id: 'purple-glow',
    label: 'Purple glow',
    object: {
      fillKind: 'gradient',
      fill: '#7030a0',
      gradientTo: '#b4a7d6',
      outline: '#3f1d5c',
      effect: 'glow',
    },
  },
  {
    id: 'black-outline',
    label: 'Black outline',
    object: { fillKind: 'none', fill: '#ffffff', gradientTo: '#ffffff', outline: '#000000' },
  },
  {
    id: 'red-shadow',
    label: 'Red shadow',
    object: {
      fillKind: 'solid',
      fill: '#c00000',
      gradientTo: '#c00000',
      outline: '#600000',
      effect: 'shadow',
    },
  },
  {
    id: 'gold-bevel',
    label: 'Gold bevel',
    object: {
      fillKind: 'gradient',
      fill: '#bf8f00',
      gradientTo: '#ffe699',
      outline: '#7f6000',
      effect: 'bevel',
    },
  },
  {
    id: 'teal-reflection',
    label: 'Teal reflection',
    object: {
      fillKind: 'gradient',
      fill: '#0f7a6d',
      gradientTo: '#7fd1c0',
      outline: '#084f45',
      effect: 'reflection',
    },
  },
];

export function applyWordArtStyle(object: DocumentTextObject, styleId: string): DocumentTextObject {
  const style = WORDART_GALLERY.find((item) => item.id === styleId) ?? WORDART_GALLERY[0];
  return normalizeTextObject({
    ...object,
    kind: 'wordart',
    wordArtStyle: style.id,
    ...style.object,
  });
}

export function defaultWordArt(textValue = 'WordArt'): DocumentTextObject {
  return applyWordArtStyle(
    normalizeTextObject({ id: newTextObjectId('wordart'), kind: 'wordart', text: textValue }),
    'blue-gradient',
  );
}

/* ---------------- Rendering ---------------- */

const escapeXml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

function wrapLines(textValue: string, charsPerLine: number): string[] {
  const lines: string[] = [];
  for (const paragraph of textValue.split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (next.length > charsPerLine && line) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** Estimated character capacity of one box (linked-flow estimate). */
export function textBoxCapacity(object: DocumentTextObject): number {
  const usableWidth =
    object.widthCm -
    object.marginLeftCm -
    object.marginRightCm -
    (object.columns - 1) * object.columnGapCm;
  const columnWidth = Math.max(0.5, usableWidth / object.columns);
  // ~0.5 em average glyph advance; 1pt = 0.0353cm.
  const charsPerLine = Math.max(1, Math.floor(columnWidth / (object.fontSizePt * 0.0176)));
  const usableHeight = Math.max(0.3, object.heightCm - object.marginTopCm - object.marginBottomCm);
  const lines = Math.max(1, Math.floor(usableHeight / (object.fontSizePt * 0.045)));
  return charsPerLine * lines * object.columns;
}

function dashArray(dash: DocumentTextObject['outlineDash']): string {
  return dash === 'dashed'
    ? ' stroke-dasharray="6 4"'
    : dash === 'dotted'
      ? ' stroke-dasharray="2 3"'
      : '';
}

function effectFilter(object: DocumentTextObject, id: string): string {
  if (object.effect === 'shadow')
    return `<filter id="${id}"><feDropShadow dx="3" dy="3" stdDeviation="3" flood-opacity="0.35"/></filter>`;
  if (object.effect === 'glow' || object.effect === 'soft-edge')
    return `<filter id="${id}"><feGaussianBlur stdDeviation="${object.effect === 'glow' ? 2.5 : 1.2}" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
  if (object.effect === 'bevel')
    return `<filter id="${id}"><feDropShadow dx="1.5" dy="1.5" stdDeviation="0.6" flood-opacity="0.5"/><feDropShadow dx="-1" dy="-1" stdDeviation="0.6" flood-color="#ffffff" flood-opacity="0.6"/></filter>`;
  return '';
}

function wordArtText(object: DocumentTextObject, width: number, height: number): string {
  const font = `font-family="${escapeXml(object.fontFamily || 'sans-serif')}" font-size="${object.fontSizePt * 1.6}" font-weight="700" letter-spacing="${object.letterSpacingPt}"`;
  const fill =
    object.fillKind === 'none'
      ? `fill="none" stroke="${object.outline}" stroke-width="1.5"`
      : `fill="url(#wa-grad)" stroke="${object.outline}" stroke-width="0.8"`;
  const label = escapeXml(object.text.split('\n')[0] || 'WordArt');
  const cx = width / 2;
  const cy = height / 2;
  switch (object.transform) {
    case 'arch-up':
      return `<defs><path id="wa-path" d="M ${width * 0.05} ${height * 0.85} Q ${cx} ${-height * 0.25} ${width * 0.95} ${height * 0.85}" fill="none"/></defs><text ${font} ${fill}><textPath href="#wa-path" startOffset="50%" text-anchor="middle">${label}</textPath></text>`;
    case 'arch-down':
      return `<defs><path id="wa-path" d="M ${width * 0.05} ${height * 0.15} Q ${cx} ${height * 1.25} ${width * 0.95} ${height * 0.15}" fill="none"/></defs><text ${font} ${fill}><textPath href="#wa-path" startOffset="50%" text-anchor="middle">${label}</textPath></text>`;
    case 'wave':
      return `<defs><path id="wa-path" d="M ${width * 0.03} ${cy} Q ${width * 0.25} ${height * 0.05} ${cx} ${cy} T ${width * 0.97} ${cy}" fill="none"/></defs><text ${font} ${fill}><textPath href="#wa-path" startOffset="50%" text-anchor="middle">${label}</textPath></text>`;
    case 'circle':
      return `<defs><path id="wa-path" d="M ${cx} ${height * 0.08} A ${width * 0.42} ${height * 0.42} 0 1 1 ${cx - 0.1} ${height * 0.08}" fill="none"/></defs><text ${font} ${fill}><textPath href="#wa-path" startOffset="0%">${label}</textPath></text>`;
    case 'chevron':
      return `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="middle" ${font} ${fill} transform="translate(0 ${height * 0.1}) skewY(-6)">${label}</text>`;
    case 'triangle':
      return `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="middle" ${font} ${fill} transform="translate(${cx} ${cy}) scale(1 1.25) translate(${-cx} ${-cy})">${label}</text>`;
    case 'slant-up':
      return `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="middle" ${font} ${fill} transform="skewY(-8)">${label}</text>`;
    case 'slant-down':
      return `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="middle" ${font} ${fill} transform="skewY(8)">${label}</text>`;
    case 'fade':
      return `<defs><linearGradient id="wa-fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.15"/><stop offset="1" stop-color="#ffffff" stop-opacity="0.85"/></linearGradient></defs><text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="middle" ${font} ${fill}>${label}</text><rect width="${width}" height="${height}" fill="url(#wa-fade)"/>`;
    default:
      return `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="middle" ${font} ${fill}>${label}</text>`;
  }
}

export function textObjectSvg(raw: unknown): string {
  const object = normalizeTextObject(raw);
  const width = Math.round(object.widthCm * 40);
  const height = Math.round(object.heightCm * 40);
  const grad =
    object.fillKind === 'gradient'
      ? `<linearGradient id="wa-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${object.gradientTo}"/><stop offset="1" stop-color="${object.fill}"/></linearGradient>`
      : `<linearGradient id="wa-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${object.fill}"/><stop offset="1" stop-color="${object.fill}"/></linearGradient>`;
  const filter = effectFilter(object, 'obj-effect');
  const filterAttr = filter ? ' filter="url(#obj-effect)"' : '';
  let body = '';
  if (object.kind === 'wordart') {
    body = wordArtText(object, width, height);
  } else if (object.kind === 'signature') {
    const signed = object.signedName
      ? `<text x="24" y="${height * 0.42}" font-family="cursive" font-size="26" fill="#1f3864">${escapeXml(object.signedName)}</text>`
      : '';
    const date = object.showDate
      ? `<text x="${width - 24}" y="${height * 0.42}" text-anchor="end" font-size="13" fill="#595959">${object.signedAt ? escapeXml(object.signedAt.slice(0, 10)) : 'Date'}</text>`
      : '';
    body =
      `<rect width="${width}" height="${height}" fill="#ffffff"/>${signed}${date}` +
      `<line x1="16" y1="${height * 0.52}" x2="${width - 16}" y2="${height * 0.52}" stroke="#404040" stroke-width="1.5"/>` +
      `<text x="16" y="${height * 0.52 + 4}" font-size="15" fill="#404040">✕</text>` +
      `<text x="36" y="${height * 0.52 + 20}" font-size="14" fill="#262626">${escapeXml(object.signerName || 'Signer')}</text>` +
      (object.signerTitle
        ? `<text x="36" y="${height * 0.52 + 38}" font-size="12" fill="#595959">${escapeXml(object.signerTitle)}</text>`
        : '') +
      (object.signerEmail
        ? `<text x="36" y="${height * 0.52 + 54}" font-size="12" fill="#595959">${escapeXml(object.signerEmail)}</text>`
        : '');
  } else if (object.kind === 'object') {
    const label = object.fileName || object.objectType;
    if (object.displayAsIcon) {
      body =
        `<rect x="${width / 2 - 30}" y="14" width="60" height="72" rx="6" fill="#ffffff" stroke="${object.outline}" stroke-width="2"/>` +
        `<path d="M ${width / 2 + 12} 14 L ${width / 2 + 30} 32 L ${width / 2 + 12} 32 Z" fill="${object.gradientTo}"/>` +
        `<text x="${width / 2}" y="66" text-anchor="middle" font-size="15" font-weight="700" fill="${object.outline}">${escapeXml(object.objectType.slice(0, 4).toUpperCase())}</text>` +
        `<text x="${width / 2}" y="108" text-anchor="middle" font-size="13" fill="#262626">${escapeXml(label)}</text>` +
        (object.linkToFile
          ? `<text x="${width / 2}" y="126" text-anchor="middle" font-size="11" fill="#595959">linked</text>`
          : '');
    } else {
      const lines = wrapLines(
        object.content || object.text || label,
        Math.max(8, Math.floor(width / 9)),
      ).slice(0, 12);
      body =
        `<rect width="${width}" height="${height}" fill="#ffffff" stroke="${object.outline}" stroke-width="1.5"/>` +
        `<rect width="${width}" height="24" fill="${object.gradientTo}"/>` +
        `<text x="10" y="17" font-size="13" font-weight="700" fill="#1f3864">${escapeXml(label)}</text>` +
        lines
          .map(
            (line, index) =>
              `<text x="10" y="${46 + index * 17}" font-size="13" font-family="monospace" fill="#262626">${escapeXml(line)}</text>`,
          )
          .join('');
    }
  } else {
    const fill =
      object.fillKind === 'none'
        ? 'none'
        : object.fillKind === 'gradient'
          ? 'url(#wa-grad)'
          : object.fill;
    const stroke =
      object.outlineWidthPt > 0
        ? ` stroke="${object.outline}" stroke-width="${object.outlineWidthPt}"${dashArray(object.outlineDash)}`
        : '';
    const double =
      object.outlineDash === 'double' && object.outlineWidthPt > 0
        ? `<rect x="4" y="4" width="${width - 8}" height="${height - 8}" fill="none" stroke="${object.outline}" stroke-width="0.8"/>`
        : '';
    const marginX = object.marginLeftCm * 40;
    const marginRight = object.marginRightCm * 40;
    const marginTop = object.marginTopCm * 40;
    const gap = object.columnGapCm * 40;
    const columnWidth =
      (width - marginX - marginRight - (object.columns - 1) * gap) / object.columns;
    const charsPerLine = Math.max(4, Math.floor(columnWidth / (object.fontSizePt * 0.72)));
    const lineHeight = object.fontSizePt * 1.55;
    const linesPerColumn = Math.max(
      1,
      Math.floor((height - marginTop - object.marginBottomCm * 40) / lineHeight),
    );
    const lines = wrapLines(object.text, charsPerLine);
    const anchor =
      object.textAlign === 'center' ? 'middle' : object.textAlign === 'right' ? 'end' : 'start';
    const texts: string[] = [];
    lines.slice(0, linesPerColumn * object.columns).forEach((line, index) => {
      const column = Math.floor(index / linesPerColumn);
      const row = index % linesPerColumn;
      const columnX = marginX + column * (columnWidth + gap);
      const x =
        object.textAlign === 'center'
          ? columnX + columnWidth / 2
          : object.textAlign === 'right'
            ? columnX + columnWidth
            : columnX;
      const usedLines = Math.min(lines.length, linesPerColumn);
      const startY =
        object.verticalAlign === 'middle'
          ? (height - usedLines * lineHeight) / 2 + lineHeight * 0.8
          : object.verticalAlign === 'bottom'
            ? height - object.marginBottomCm * 40 - (usedLines - 1) * lineHeight
            : marginTop + lineHeight * 0.8;
      texts.push(
        `<text x="${x}" y="${startY + row * lineHeight}" text-anchor="${anchor}" font-family="${escapeXml(object.fontFamily || 'sans-serif')}" font-size="${object.fontSizePt * 1.35}"${object.bold ? ' font-weight="700"' : ''}${object.italic ? ' font-style="italic"' : ''} letter-spacing="${object.letterSpacingPt}" fill="${object.textColour}">${escapeXml(line)}</text>`,
      );
    });
    body = `<rect width="${width}" height="${height}" fill="${fill}"${stroke}/>${double}${texts.join('')}`;
  }
  const reflection =
    object.effect === 'reflection'
      ? `<g opacity="0.25" transform="translate(0 ${height * 2 + 4}) scale(1 -1)">${body}</g>`
      : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(object.text.slice(0, 80))}"><defs>${grad}${filter}</defs><g${filterAttr}>${body}</g>${reflection}</svg>`;
}

export function textObjectBoxStyle(raw: unknown): string {
  const object = normalizeTextObject(raw);
  const parts = [`width:${object.widthCm}cm`, `height:${object.heightCm}cm`, 'max-width:100%'];
  if (object.rotation) parts.push(`transform:rotate(${object.rotation}deg)`);
  if (object.wrap === 'square' || object.wrap === 'tight' || object.wrap === 'through') {
    parts.push('float:left', 'margin:0.2cm 0.4cm 0.2cm 0');
  } else if (object.wrap === 'behind' || object.wrap === 'in-front') {
    parts.push('position:relative', object.wrap === 'behind' ? 'z-index:-1' : 'z-index:2');
  } else {
    parts.push('margin:0.35em auto');
  }
  return parts.join(';');
}

export function textObjectToText(raw: unknown): string {
  const object = normalizeTextObject(raw);
  if (object.kind === 'signature') {
    return [
      object.signedName ? `Signed: ${object.signedName}` : 'Signature line',
      object.signerName,
      object.signerTitle,
      object.signedAt ? object.signedAt.slice(0, 10) : '',
    ]
      .filter(Boolean)
      .join('\n');
  }
  if (object.kind === 'object') {
    return object.content || object.fileName || object.objectType;
  }
  return object.text;
}

/* ---------------- Linked text boxes ---------------- */

export function linkTextBoxes(
  objects: DocumentTextObject[],
  fromId: string,
  toId: string,
): DocumentTextObject[] {
  if (fromId === toId) return objects;
  const from = objects.find((item) => item.id === fromId);
  const to = objects.find((item) => item.id === toId);
  if (!from || !to || from.nextId || to.previousId) return objects;
  // Refuse cycles: walking forward from `to` must not reach `from`.
  let cursor: DocumentTextObject | undefined = to;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor.id)) {
    if (cursor.id === fromId) return objects;
    seen.add(cursor.id);
    cursor = objects.find((item) => item.id === cursor?.nextId);
  }
  return objects.map((item) =>
    item.id === fromId
      ? { ...item, nextId: toId }
      : item.id === toId
        ? { ...item, previousId: fromId }
        : item,
  );
}

export function breakTextBoxLink(objects: DocumentTextObject[], id: string): DocumentTextObject[] {
  const target = objects.find((item) => item.id === id);
  if (!target) return objects;
  return objects.map((item) => {
    if (item.id === id) return { ...item, nextId: null, previousId: null };
    if (item.id === target.nextId) return { ...item, previousId: null };
    if (item.id === target.previousId) return { ...item, nextId: null };
    return item;
  });
}

export function textBoxChain(objects: DocumentTextObject[], id: string): DocumentTextObject[] {
  const byId = new Map(objects.map((item) => [item.id, item]));
  let head = byId.get(id);
  if (!head) return [];
  const seenBack = new Set<string>();
  while (head.previousId && byId.has(head.previousId) && !seenBack.has(head.id)) {
    seenBack.add(head.id);
    head = byId.get(head.previousId) as DocumentTextObject;
  }
  const chain: DocumentTextObject[] = [];
  const seen = new Set<string>();
  let cursor: DocumentTextObject | undefined = head;
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    chain.push(cursor);
    cursor = cursor.nextId ? byId.get(cursor.nextId) : undefined;
  }
  return chain;
}

export interface LinkedFlowResult {
  /** Text rendered in each box, keyed by box id. */
  segments: Record<string, string>;
  /** Text that fits nowhere in the chain (never dropped silently). */
  overflow: string;
  capacities: Record<string, number>;
}

/** Distribute the head box's text across its linked chain. */
export function flowLinkedText(objects: DocumentTextObject[], headId: string): LinkedFlowResult {
  const chain = textBoxChain(objects, headId);
  const segments: Record<string, string> = {};
  const capacities: Record<string, number> = {};
  if (!chain.length) return { segments, overflow: '', capacities };
  let remaining = chain[0].text;
  for (const box of chain) {
    const capacity = textBoxCapacity(box);
    capacities[box.id] = capacity;
    if (remaining.length <= capacity) {
      segments[box.id] = remaining;
      remaining = '';
    } else {
      // Break at the last word boundary inside capacity when possible.
      const slice = remaining.slice(0, capacity);
      const boundary = slice.lastIndexOf(' ');
      const cut = boundary > capacity * 0.5 ? boundary : capacity;
      segments[box.id] = remaining.slice(0, cut);
      remaining = remaining.slice(cut).replace(/^ /, '');
    }
  }
  return { segments, overflow: remaining, capacities };
}

/* ---------------- Quick Parts / Building Blocks ---------------- */

export const BUILDING_BLOCK_CATEGORIES = [
  'autotext',
  'document-property',
  'field',
  'header',
  'footer',
  'cover',
  'table',
  'text-box',
] as const;
export type BuildingBlockCategory = (typeof BUILDING_BLOCK_CATEGORIES)[number];

export interface BuildingBlock {
  id: string;
  name: string;
  category: BuildingBlockCategory;
  description: string;
  /** Literal text, or a property/field key for those categories. */
  content: string;
  builtIn: boolean;
}

export const DOCUMENT_PROPERTIES = [
  'title',
  'author',
  'subject',
  'keywords',
  'category',
  'comments',
  'company',
  'manager',
] as const;

export const FIELD_TYPES = [
  'page',
  'numpages',
  'date',
  'time',
  'filename',
  'author',
  'title',
  'subject',
  'keywords',
  'comments',
] as const;

const block = (
  id: string,
  name: string,
  category: BuildingBlockCategory,
  content: string,
  description = '',
): BuildingBlock => ({ id, name, category, content, description, builtIn: true });

export const BUILDING_BLOCKS: BuildingBlock[] = [
  block('autotext-address', 'Address', 'autotext', 'Street 1\nCity, ZIP'),
  block('autotext-closing', 'Closing', 'autotext', 'Kind regards,'),
  block('autotext-disclaimer', 'Disclaimer', 'autotext', 'This document is confidential.'),
  block('autotext-attention', 'Attention line', 'autotext', 'Attention: '),
  ...DOCUMENT_PROPERTIES.map((property) =>
    block(`property-${property}`, property, 'document-property', property),
  ),
  ...FIELD_TYPES.map((field) => block(`field-${field}`, field, 'field', field)),
  block('header-title-date', 'Title and date', 'header', '{title}\t{date}'),
  block('footer-page-x-of-y', 'Page X of Y', 'footer', 'Page {page} of {pages}'),
  block('cover-title', 'Cover title', 'cover', 'Document title\nSubtitle'),
  block('table-simple', 'Simple table', 'table', 'Column 1\tColumn 2\nValue\tValue'),
  block('textbox-sidebar', 'Sidebar text box', 'text-box', 'Sidebar'),
];

export function normalizeBuildingBlock(value: unknown): BuildingBlock {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const name = text(raw.name, 'Quick Part', 120).trim() || 'Quick Part';
  return {
    id: slugId(raw.id, slugId(name, 'quick-part')),
    name,
    category: pick(raw.category, BUILDING_BLOCK_CATEGORIES, 'autotext'),
    description: text(raw.description, '', 300),
    content: text(raw.content, '', 20_000),
    builtIn: raw.builtIn === true,
  };
}

const fold = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function searchBuildingBlocks(
  blocks: BuildingBlock[],
  query = '',
  category: BuildingBlockCategory | 'all' = 'all',
): BuildingBlock[] {
  const needle = fold(query.trim());
  return blocks
    .map(normalizeBuildingBlock)
    .filter((item) => category === 'all' || item.category === category)
    .filter(
      (item) =>
        !needle ||
        fold(`${item.name} ${item.description} ${item.content} ${item.category}`).includes(needle),
    )
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}

export function upsertBuildingBlock(
  blocks: BuildingBlock[],
  entry: BuildingBlock,
): BuildingBlock[] {
  const next = normalizeBuildingBlock({ ...entry, builtIn: false });
  const existing = blocks.findIndex((item) => item.id === next.id && !item.builtIn);
  if (existing >= 0) {
    return blocks.map((item, index) => (index === existing ? next : item));
  }
  let id = next.id;
  let suffix = 2;
  while (blocks.some((item) => item.id === id)) {
    id = `${next.id}-${suffix}`;
    suffix += 1;
  }
  return [...blocks, { ...next, id }];
}

export function deleteBuildingBlock(blocks: BuildingBlock[], id: string): BuildingBlock[] {
  return blocks.filter((item) => item.id !== id || item.builtIn);
}

export interface BuildingBlockContext {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
  category?: string;
  comments?: string;
  company?: string;
  manager?: string;
  filename?: string;
  page?: number;
  totalPages?: number;
  date?: string;
  locale?: string;
}

export function resolveField(field: string, context: BuildingBlockContext = {}): string {
  const date = context.date ? new Date(context.date) : new Date();
  switch (field) {
    case 'page':
      return String(context.page ?? 1);
    case 'numpages':
      return String(context.totalPages ?? 1);
    case 'date':
      return formatDateTime(date, 'date-long', context.locale);
    case 'time':
      return formatDateTime(date, 'time', context.locale);
    case 'filename':
      return context.filename ?? '';
    default:
      return String(context[field as keyof BuildingBlockContext] ?? '');
  }
}

export function resolveBuildingBlock(
  entry: BuildingBlock,
  context: BuildingBlockContext = {},
): string {
  const item = normalizeBuildingBlock(entry);
  if (item.category === 'document-property' || item.category === 'field') {
    return resolveField(item.content, context);
  }
  return item.content
    .replaceAll('{title}', context.title ?? '')
    .replaceAll('{author}', context.author ?? '')
    .replaceAll('{page}', String(context.page ?? 1))
    .replaceAll('{pages}', String(context.totalPages ?? 1))
    .replaceAll('{date}', resolveField('date', context));
}

/* ---------------- Date & time ---------------- */

export const DATE_TIME_FORMATS = [
  { id: 'date-long', label: '27 December 2026', options: { dateStyle: 'long' } },
  { id: 'date-full', label: 'Sunday, 27 December 2026', options: { dateStyle: 'full' } },
  { id: 'date-medium', label: '27 Dec 2026', options: { dateStyle: 'medium' } },
  { id: 'date-short', label: '27/12/2026', options: { dateStyle: 'short' } },
  { id: 'date-iso', label: '2026-12-27', options: null },
  { id: 'time', label: '14:30', options: { hour: '2-digit', minute: '2-digit' } },
  {
    id: 'time-seconds',
    label: '14:30:05',
    options: { hour: '2-digit', minute: '2-digit', second: '2-digit' },
  },
  {
    id: 'date-time',
    label: '27 December 2026 14:30',
    options: { dateStyle: 'long', hour: '2-digit', minute: '2-digit' },
  },
] as const;
export type DateTimeFormatId = (typeof DATE_TIME_FORMATS)[number]['id'];

export function formatDateTime(date: Date, formatId: string, locale = 'en-GB'): string {
  const format = DATE_TIME_FORMATS.find((item) => item.id === formatId) ?? DATE_TIME_FORMATS[0];
  if (format.id === 'date-iso') return date.toISOString().slice(0, 10);
  try {
    return new Intl.DateTimeFormat(locale, format.options as Intl.DateTimeFormatOptions).format(
      date,
    );
  } catch {
    return new Intl.DateTimeFormat('en-GB', format.options as Intl.DateTimeFormatOptions).format(
      date,
    );
  }
}

/** Field token inserted for update-automatically date/time. */
export function dateTimeFieldToken(formatId: string): string {
  return `{datetime:${DATE_TIME_FORMATS.some((item) => item.id === formatId) ? formatId : 'date-long'}}`;
}

export function resolveDateTimeTokens(value: string, date: Date, locale = 'en-GB'): string {
  return value.replace(/\{datetime:([a-z-]+)\}/g, (_match, formatId: string) =>
    formatDateTime(date, formatId, locale),
  );
}

/* ---------------- Signature / object / line ---------------- */

export function defaultSignatureLine(): DocumentTextObject {
  return normalizeTextObject({
    id: newTextObjectId('signature'),
    kind: 'signature',
    widthCm: 10,
    heightCm: 4,
    fillKind: 'none',
    outlineWidthPt: 0,
    text: '',
  });
}

export function signSignatureLine(
  object: DocumentTextObject,
  signedName: string,
  at: Date = new Date(),
): DocumentTextObject {
  return normalizeTextObject({
    ...object,
    signedName: signedName.trim().slice(0, 200),
    signedAt: signedName.trim() ? at.toISOString() : null,
  });
}

export const OBJECT_TYPES = [
  { id: 'document', label: 'Document' },
  { id: 'spreadsheet', label: 'Spreadsheet' },
  { id: 'chart', label: 'Chart' },
  { id: 'presentation', label: 'Presentation' },
  { id: 'image', label: 'Image' },
  { id: 'package', label: 'Package' },
] as const;

export function defaultEmbeddedObject(objectType = 'document'): DocumentTextObject {
  return normalizeTextObject({
    id: newTextObjectId('object'),
    kind: 'object',
    objectType,
    widthCm: 10,
    heightCm: 6,
    text: '',
    content: '',
  });
}

/** Convert an embedded object to another type, keeping its payload. */
export function convertEmbeddedObject(
  object: DocumentTextObject,
  objectType: string,
): DocumentTextObject {
  return normalizeTextObject({ ...object, kind: 'object', objectType });
}

export const HORIZONTAL_LINE_STYLES = [
  { id: 'solid', label: 'Solid', colour: '#404040', widthPt: 1 },
  { id: 'double', label: 'Double', colour: '#404040', widthPt: 2.25 },
  { id: 'dashed', label: 'Dashed', colour: '#808080', widthPt: 1 },
  { id: 'dotted', label: 'Dotted', colour: '#808080', widthPt: 1 },
  { id: 'accent', label: 'Accent', colour: '#2f5597', widthPt: 2.25 },
] as const;

export function horizontalLineObject(styleId = 'solid'): DocumentTextObject {
  const style =
    HORIZONTAL_LINE_STYLES.find((item) => item.id === styleId) ?? HORIZONTAL_LINE_STYLES[0];
  return normalizeTextObject({
    id: newTextObjectId('textbox'),
    kind: 'textbox',
    text: '',
    widthCm: 16,
    heightCm: 0.3,
    fillKind: 'solid',
    fill: style.colour,
    gradientTo: style.colour,
    outline: style.colour,
    outlineWidthPt: style.widthPt,
    outlineDash:
      style.id === 'double'
        ? 'double'
        : style.id === 'dashed'
          ? 'dashed'
          : style.id === 'dotted'
            ? 'dotted'
            : 'solid',
    marginTopCm: 0,
    marginBottomCm: 0,
    marginLeftCm: 0,
    marginRightCm: 0,
  });
}

/* ---------------- Drop cap ---------------- */

export const DROP_CAP_MODES = ['dropped', 'in-margin'] as const;
export type DropCapMode = (typeof DROP_CAP_MODES)[number];

export interface DropCap {
  mode: DropCapMode | null;
  lines: number;
  distanceCm: number;
  fontFamily: string;
}

export function normalizeDropCap(attrs: Record<string, unknown> | undefined): DropCap {
  return {
    mode: DROP_CAP_MODES.includes(attrs?.dropCapMode as DropCapMode)
      ? (attrs?.dropCapMode as DropCapMode)
      : null,
    lines: Math.round(clamp(attrs?.dropCapLines, 3, 1, 10)),
    distanceCm: clamp(attrs?.dropCapDistanceCm, 0.25, 0, 2),
    fontFamily: text(attrs?.dropCapFont, '', 100),
  };
}

export function dropCapAttrs(dropCap: DropCap | null): Record<string, unknown> {
  if (!dropCap?.mode) {
    return {
      dropCapMode: null,
      dropCapLines: null,
      dropCapDistanceCm: null,
      dropCapFont: null,
    };
  }
  return {
    dropCapMode: dropCap.mode,
    dropCapLines: dropCap.lines,
    dropCapDistanceCm: dropCap.distanceCm,
    dropCapFont: dropCap.fontFamily || null,
  };
}
