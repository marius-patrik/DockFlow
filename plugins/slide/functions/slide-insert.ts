import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { SLIDE_FONT_SIZE } from './slide-font';
import {
  blankDeck,
  makeSlide,
  makeSlideShape,
  makeSlideTransition,
  newSlideId,
  type Slide,
  type SlideDeck,
  type SlideShape,
} from './slide-model';

/** Insert §3.1 engine (slice 10): tables (grid/dialog/drawn/embedded
 * sheet), pictures (device/stock/online/icons/screenshot), photo
 * album, placeholder + replace. Pure, shared client/server. */

export const TABLE_GRID_COLS = 10;
export const TABLE_GRID_ROWS = 8;
export const TABLE_MAX_COLS = 20;
export const TABLE_MAX_ROWS = 50;

const clampInt = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, Math.round(Number.isFinite(v) ? v : lo)));

export function makeInsertTable(
  rows: number,
  cols: number,
  deck: Pick<SlideDeck, 'widthIn' | 'heightIn'>,
): SlideShape {
  const r = clampInt(rows, 1, TABLE_MAX_ROWS);
  const c = clampInt(cols, 1, TABLE_MAX_COLS);
  const w = Math.min(deck.widthIn - 2, Math.max(3, c * 1.6));
  const h = Math.min(deck.heightIn - 2.4, 0.55 + r * 0.5);
  return makeSlideShape({
    kind: 'table',
    name: 'Table',
    x: (deck.widthIn - w) / 2,
    y: Math.max(0.6, (deck.heightIn - h) / 2),
    w,
    h,
    fontSize: SLIDE_FONT_SIZE.body,
    table: {
      headerRow: true,
      bandedRows: true,
      colWidthsIn: [],
      rowHeightsIn: [],
      embeddedSheet: false,
      sheetName: 'Sheet1',
      rows: Array.from({ length: r }, (_, ri) =>
        Array.from({ length: c }, (_, ci) => (ri === 0 ? `Header ${ci + 1}` : '')),
      ),
    },
  });
}

/** Draw Table: outer rect (inches) + divider fractions (0..1) inside it. */
export function drawnTableShape(
  rect: { x: number; y: number; w: number; h: number },
  colDividers: number[],
  rowDividers: number[],
): SlideShape {
  const cols = [...new Set(colDividers.filter((d) => d > 0.02 && d < 0.98))].sort((a, b) => a - b);
  const rows = [...new Set(rowDividers.filter((d) => d > 0.02 && d < 0.98))].sort((a, b) => a - b);
  const spans = (dividers: number[], total: number) => {
    const edges = [0, ...dividers, 1];
    return edges.slice(1).map((edge, i) => Math.max(0.05, (edge - (edges[i] ?? 0)) * total));
  };
  const colWidthsIn = spans(cols, rect.w);
  const rowHeightsIn = spans(rows, rect.h);
  return makeSlideShape({
    kind: 'table',
    name: 'Drawn table',
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    fontSize: SLIDE_FONT_SIZE.body,
    table: {
      headerRow: false,
      bandedRows: false,
      colWidthsIn,
      rowHeightsIn,
      embeddedSheet: false,
      sheetName: 'Sheet1',
      rows: rowHeightsIn.map(() => colWidthsIn.map(() => '')),
    },
  });
}

/** Table eraser: drop the divider nearest the click fraction. */
export function eraseNearestDivider(dividers: number[], at: number): number[] {
  if (!dividers.length) return dividers;
  let nearest = 0;
  for (let i = 1; i < dividers.length; i++) {
    if (Math.abs((dividers[i] ?? 0) - at) < Math.abs((dividers[nearest] ?? 0) - at)) nearest = i;
  }
  return dividers.filter((_, i) => i !== nearest);
}

/** Embedded spreadsheet cell evaluation: numbers, =SUM/AVERAGE/MIN/MAX/
 * COUNT over A1:B2 ranges, cell refs and + - * / ( ) arithmetic. */
export function evaluateSheetCells(rows: string[][]): string[][] {
  const cellValue = (ref: string, depth: number): number => {
    const m = /^([A-Z]+)(\d+)$/.exec(ref.toUpperCase());
    if (!m || depth > 8) return 0;
    let col = 0;
    for (const ch of m[1] ?? '') col = col * 26 + (ch.charCodeAt(0) - 64);
    const raw = rows[Number(m[2]) - 1]?.[col - 1] ?? '';
    const n = Number(raw);
    if (raw.trim() !== '' && Number.isFinite(n)) return n;
    if (raw.startsWith('=')) return evaluateFormula(raw.slice(1), depth + 1);
    return 0;
  };
  const rangeValues = (range: string, depth: number): number[] => {
    const [a = '', b] = range.split(':');
    const pa = /^([A-Z]+)(\d+)$/.exec(a.toUpperCase());
    const pb = /^([A-Z]+)(\d+)$/.exec((b ?? a ?? '').toUpperCase());
    if (!pa || !pb) return [];
    const colOf = (letters: string) => {
      let c = 0;
      for (const ch of letters) c = c * 26 + (ch.charCodeAt(0) - 64);
      return c;
    };
    const values: number[] = [];
    for (
      let r = Math.min(+(pa[2] ?? 0), +(pb[2] ?? 0));
      r <= Math.max(+(pa[2] ?? 0), +(pb[2] ?? 0));
      r++
    ) {
      for (
        let c = Math.min(colOf(pa[1] ?? ''), colOf(pb[1] ?? ''));
        c <= Math.max(colOf(pa[1] ?? ''), colOf(pb[1] ?? ''));
        c++
      ) {
        let letters = '';
        for (let n = c; n > 0; n = Math.floor((n - 1) / 26)) {
          letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
        }
        values.push(cellValue(`${letters}${r}`, depth));
      }
    }
    return values;
  };
  const evaluateFormula = (formula: string, depth: number): number => {
    let expr = formula.replace(
      /\b(SUM|AVERAGE|MIN|MAX|COUNT)\(([A-Za-z]+\d+(?::[A-Za-z]+\d+)?)\)/gi,
      (_all, fn: string, range: string) => {
        const values = rangeValues(range, depth);
        const name = fn.toUpperCase();
        const result =
          name === 'SUM'
            ? values.reduce((s, v) => s + v, 0)
            : name === 'AVERAGE'
              ? values.length
                ? values.reduce((s, v) => s + v, 0) / values.length
                : 0
              : name === 'MIN'
                ? Math.min(...values, 0)
                : name === 'MAX'
                  ? Math.max(...values, 0)
                  : values.length;
        return `(${result})`;
      },
    );
    expr = expr.replace(/\b[A-Za-z]+\d+\b/g, (ref) => `(${cellValue(ref, depth)})`);
    if (!/^[\d+\-*/().\s]+$/.test(expr)) return 0;
    try {
      const value = Function(`"use strict"; return (${expr || '0'})`)() as unknown;
      return typeof value === 'number' && Number.isFinite(value) ? value : 0;
    } catch (error) {
      ignoreCaughtError(
        'evaluate sheet cell formula',
        error,
        'an unevaluable formula cell reads as zero',
      );
      return 0;
    }
  };
  return rows.map((row) =>
    row.map((cell) => {
      if (!cell.startsWith('=')) return cell;
      const value = evaluateFormula(cell.slice(1), 0);
      return String(Math.round(value * 1e6) / 1e6);
    }),
  );
}

export function makeEmbeddedSheetShape(deck: Pick<SlideDeck, 'widthIn' | 'heightIn'>): SlideShape {
  const shape = makeInsertTable(5, 4, deck);
  return {
    ...shape,
    name: 'Embedded spreadsheet',
    table: {
      headerRow: false,
      bandedRows: false,
      colWidthsIn: [],
      rowHeightsIn: [],
      embeddedSheet: true,
      sheetName: 'Sheet1',
      rows: [
        ['Item', 'Q1', 'Q2', 'Total'],
        ['Alpha', '10', '20', '=SUM(B2:C2)'],
        ['Beta', '5', '7', '=SUM(B3:C3)'],
        ['Gamma', '3', '4', '=SUM(B4:C4)'],
        ['Total', '=SUM(B2:B4)', '=SUM(C2:C4)', '=SUM(D2:D4)'],
      ],
    },
  };
}

/** Fit a picture inside the slide keeping aspect; cascade multi-insert. */
export function fitPictureSize(
  natural: { w: number; h: number },
  deck: Pick<SlideDeck, 'widthIn' | 'heightIn'>,
  index = 0,
): { x: number; y: number; w: number; h: number } {
  const maxW = deck.widthIn - 1.4;
  const maxH = deck.heightIn - 1.4;
  const aspect = natural.w > 0 && natural.h > 0 ? natural.w / natural.h : 4 / 3;
  let w = maxW;
  let h = w / aspect;
  if (h > maxH) {
    h = maxH;
    w = h * aspect;
  }
  const offset = (index % 6) * 0.35;
  return {
    x: Math.max(0.2, (deck.widthIn - w) / 2 + offset),
    y: Math.max(0.2, (deck.heightIn - h) / 2 + offset),
    w,
    h,
  };
}

export function makePictureShape(
  dataUrl: string,
  name: string,
  natural: { w: number; h: number },
  deck: Pick<SlideDeck, 'widthIn' | 'heightIn'>,
  index = 0,
): SlideShape {
  return makeSlideShape({
    kind: 'image',
    name: name || 'Picture',
    ...fitPictureSize(natural, deck, index),
    imageDataUrl: dataUrl,
    altText: name || '',
  });
}

/** Built-in stock catalogue: generated SVG art, licence-safe, offline. */
export interface StockImage {
  id: string;
  title: string;
  category: string;
  keywords: string;
  dataUrl: string;
}

function stockSvg(from: string, to: string, motif: string): string {
  const shapes: Record<string, string> = {
    sun: '<circle cx="620" cy="150" r="80" fill="#ffffff" opacity="0.85"/><path d="M0 420 L260 240 L430 380 L600 220 L800 420 L800 500 L0 500 Z" fill="#000000" opacity="0.28"/>',
    waves:
      '<path d="M0 300 Q200 220 400 300 T800 300 L800 500 L0 500 Z" fill="#ffffff" opacity="0.35"/><path d="M0 370 Q200 300 400 370 T800 370 L800 500 L0 500 Z" fill="#000000" opacity="0.22"/>',
    grid: '<g stroke="#ffffff" stroke-opacity="0.4"><path d="M100 0V500M200 0V500M300 0V500M400 0V500M500 0V500M600 0V500M700 0V500M0 100H800M0 200H800M0 300H800M0 400H800"/></g><circle cx="400" cy="250" r="90" fill="#ffffff" opacity="0.8"/>',
    bars: '<g fill="#ffffff" opacity="0.85"><rect x="140" y="300" width="70" height="150"/><rect x="250" y="230" width="70" height="220"/><rect x="360" y="160" width="70" height="290"/><rect x="470" y="90" width="70" height="360"/></g>',
    orbit:
      '<g fill="none" stroke="#ffffff" stroke-opacity="0.6"><circle cx="400" cy="250" r="70"/><circle cx="400" cy="250" r="140"/><circle cx="400" cy="250" r="210"/></g><circle cx="400" cy="250" r="34" fill="#ffffff"/><circle cx="540" cy="250" r="16" fill="#ffffff"/>',
    leaf: '<path d="M400 440 C220 340 200 160 400 60 C600 160 580 340 400 440 Z" fill="#ffffff" opacity="0.75"/><path d="M400 440 L400 90" stroke="#000000" stroke-opacity="0.25" stroke-width="8"/>',
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="800" height="500" fill="url(#g)"/>${shapes[motif] ?? shapes.sun}</svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

const STOCK_DEFS: [string, string, string, string, string, string][] = [
  [
    'mountain-dawn',
    'Mountain dawn',
    'Nature',
    'mountain sunrise landscape peak',
    '#f59e0b',
    '#7c2d12',
  ],
  ['ocean-waves', 'Ocean waves', 'Nature', 'sea ocean water waves coast', '#0ea5e9', '#164e63'],
  ['forest-leaf', 'Forest leaf', 'Nature', 'leaf forest green plant', '#22c55e', '#14532d'],
  [
    'growth-chart',
    'Growth chart',
    'Business',
    'growth chart bars success finance',
    '#2563eb',
    '#172554',
  ],
  ['team-grid', 'Team grid', 'Business', 'team people network collaboration', '#8b5cf6', '#2e1065'],
  [
    'orbit-tech',
    'Orbit tech',
    'Technology',
    'orbit space technology network',
    '#06b6d4',
    '#083344',
  ],
  ['circuit-grid', 'Circuit grid', 'Technology', 'circuit chip grid digital', '#334155', '#020617'],
  [
    'sunset-hills',
    'Sunset hills',
    'Nature',
    'sunset hills evening landscape',
    '#f97316',
    '#581c87',
  ],
  [
    'abstract-waves',
    'Abstract waves',
    'Abstract',
    'abstract waves gradient background',
    '#ec4899',
    '#500724',
  ],
  [
    'abstract-orbit',
    'Abstract orbit',
    'Abstract',
    'abstract circles orbit background',
    '#6366f1',
    '#1e1b4b',
  ],
  ['city-bars', 'City skyline', 'Business', 'city skyline buildings urban', '#475569', '#0f172a'],
  ['leaf-light', 'Leaf light', 'Abstract', 'leaf light minimal background', '#84cc16', '#365314'],
];
const STOCK_MOTIFS = ['sun', 'waves', 'leaf', 'bars', 'grid', 'orbit'];

export const STOCK_CATEGORIES = ['All', 'Nature', 'Business', 'Technology', 'Abstract'];

export const STOCK_IMAGES: StockImage[] = STOCK_DEFS.map(
  ([id, title, category, keywords, from, to], i) => ({
    id,
    title,
    category,
    keywords,
    dataUrl: stockSvg(from, to, STOCK_MOTIFS[i % STOCK_MOTIFS.length] ?? ''),
  }),
);

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function searchStockImages(query: string, category = 'All'): StockImage[] {
  const q = fold(query.trim());
  return STOCK_IMAGES.filter(
    (img) =>
      (category === 'All' || img.category === category) &&
      (!q || fold(`${img.title} ${img.category} ${img.keywords}`).includes(q)),
  );
}

/** Icons-as-pictures: simple built-in glyphs inserted as image shapes. */
export interface IconPicture {
  id: string;
  title: string;
  dataUrl: string;
}

function iconSvg(path: string, color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

export const ICON_PICTURES: IconPicture[] = [
  [
    'star',
    'Star',
    '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6L3.2 9.4l6.1-.8z"/>',
    '#f59e0b',
  ],
  [
    'heart',
    'Heart',
    '<path d="M12 20s-7-4.5-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.5-9 9-9 9z"/>',
    '#ef4444',
  ],
  ['check', 'Check', '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9"/>', '#22c55e'],
  [
    'idea',
    'Idea',
    '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 1 4 10c-.7.6-1 1.2-1 2h-6c0-.8-.3-1.4-1-2a6 6 0 0 1 4-10z"/>',
    '#eab308',
  ],
  ['chart', 'Chart', '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>', '#2563eb'],
  [
    'globe',
    'Globe',
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z"/>',
    '#0891b2',
  ],
  [
    'mail',
    'Mail',
    '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    '#7c3aed',
  ],
  ['shield', 'Shield', '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/>', '#0f766e'],
].map(([id = '', title = '', path = '', color = '']) => ({
  id,
  title,
  dataUrl: iconSvg(path, color),
}));

export function makeIconPicture(
  id: string,
  deck: Pick<SlideDeck, 'widthIn' | 'heightIn'>,
): SlideShape | null {
  const icon = ICON_PICTURES.find((i) => i.id === id);
  if (!icon) return null;
  return makeSlideShape({
    kind: 'image',
    name: icon.title,
    x: deck.widthIn / 2 - 0.9,
    y: deck.heightIn / 2 - 0.9,
    w: 1.8,
    h: 1.8,
    imageDataUrl: icon.dataUrl,
    altText: icon.title,
  });
}

export interface OnlinePicture {
  id: string;
  title: string;
  url: string;
  thumbnail: string;
  creator: string;
  licence: string;
  width: number;
  height: number;
}

/** Parse an Openverse image search response (Creative Commons). */
export function parseOnlinePictureResults(json: unknown): OnlinePicture[] {
  const results = (json as { results?: unknown[] })?.results;
  if (!Array.isArray(results)) return [];
  const out: OnlinePicture[] = [];
  for (const raw of results) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const url = typeof r.url === 'string' ? r.url : '';
    if (!/^https:\/\//.test(url)) continue;
    out.push({
      id: String(r.id ?? url),
      title: String(r.title ?? 'Untitled').slice(0, 200),
      url,
      thumbnail: typeof r.thumbnail === 'string' ? r.thumbnail : url,
      creator: String(r.creator ?? '').slice(0, 120),
      licence:
        `CC ${String(r.license ?? '').toUpperCase()} ${String(r.license_version ?? '')}`.trim(),
      width: typeof r.width === 'number' ? r.width : 800,
      height: typeof r.height === 'number' ? r.height : 600,
    });
  }
  return out;
}

export const ONLINE_PICTURE_PROVIDERS = [
  { id: 'openverse', label: 'Openverse (Creative Commons)', status: 'ready' },
  { id: 'bing', label: 'Bing image search', status: 'needs-key' },
  { id: 'onedrive', label: 'OneDrive / SharePoint', status: 'needs-account' },
] as const;

/** Screen clipping: drag rect (fractions) → pixel crop of the frame. */
export function clipRect(
  frame: { w: number; h: number },
  drag: { x0: number; y0: number; x1: number; y1: number },
): { x: number; y: number; w: number; h: number } {
  const x = Math.max(0, Math.min(drag.x0, drag.x1)) * frame.w;
  const y = Math.max(0, Math.min(drag.y0, drag.y1)) * frame.h;
  const w = Math.abs(drag.x1 - drag.x0) * frame.w;
  const h = Math.abs(drag.y1 - drag.y0) * frame.h;
  return {
    x: Math.round(x),
    y: Math.round(y),
    w: Math.max(1, Math.round(Math.min(w, frame.w - x))),
    h: Math.max(1, Math.round(Math.min(h, frame.h - y))),
  };
}

export interface PhotoAlbumImage {
  dataUrl: string;
  caption: string;
  rotation: number;
  brightness: number;
  contrast: number;
  grayscale: boolean;
}

export interface PhotoAlbumOptions {
  title: string;
  perSlide: 1 | 2 | 4;
  frameShape: 'rect' | 'rounded' | 'oval';
  captions: boolean;
}

/** Photo album: a new deck, images laid out per slide with captions. */
export function buildPhotoAlbumDeck(
  images: PhotoAlbumImage[],
  options: PhotoAlbumOptions,
): SlideDeck {
  const deck = blankDeck();
  deck.title = options.title || 'Photo album';
  const titleSlide: Slide = makeSlide({
    id: newSlideId(),
    background: '#111827',
    notes: '',
    layout: 'title',
    hidden: false,
    transition: makeSlideTransition({ kind: 'fade' }),
    shapes: [
      makeSlideShape({
        kind: 'text',
        role: 'title',
        name: 'Title',
        x: 0.7,
        y: 2.8,
        w: deck.widthIn - 1.4,
        h: 1.4,
        text: deck.title,
        fontSize: SLIDE_FONT_SIZE.display,
        bold: true,
        color: '#ffffff',
        align: 'center',
      }),
    ],
  });
  const slides: Slide[] = [titleSlide];
  const cols = options.perSlide === 4 ? 2 : options.perSlide;
  const rowsPerSlide = options.perSlide === 4 ? 2 : 1;
  for (let start = 0; start < images.length; start += options.perSlide) {
    const batch = images.slice(start, start + options.perSlide);
    const shapes: SlideShape[] = [];
    const cellW = (deck.widthIn - 1.2) / cols;
    const cellH = (deck.heightIn - 1.0) / rowsPerSlide;
    batch.forEach((image, i) => {
      const cx = 0.6 + (i % cols) * cellW;
      const cy = 0.5 + Math.floor(i / cols) * cellH;
      const captionH = options.captions && image.caption ? 0.45 : 0;
      shapes.push(
        makeSlideShape({
          kind: 'image',
          name: image.caption || `Photo ${start + i + 1}`,
          x: cx + 0.15,
          y: cy + 0.1,
          w: cellW - 0.3,
          h: cellH - 0.2 - captionH,
          rotation: image.rotation,
          imageDataUrl: image.dataUrl,
          altText: image.caption,
          imageBrightness: image.brightness,
          imageContrast: image.contrast,
          imageGrayscale: image.grayscale,
          frameShape: options.frameShape,
        }),
      );
      if (captionH) {
        shapes.push(
          makeSlideShape({
            kind: 'text',
            name: 'Caption',
            x: cx + 0.15,
            y: cy + cellH - captionH - 0.05,
            w: cellW - 0.3,
            h: captionH,
            text: image.caption,
            fontSize: SLIDE_FONT_SIZE.small,
            align: 'center',
          }),
        );
      }
    });
    slides.push(
      makeSlide({
        id: newSlideId(),
        background: '#ffffff',
        notes: '',
        layout: 'blank',
        hidden: false,
        transition: makeSlideTransition({ kind: 'fade' }),
        shapes,
      }),
    );
  }
  deck.slides = slides;
  return deck;
}

export function makePicturePlaceholder(deck: Pick<SlideDeck, 'widthIn' | 'heightIn'>): SlideShape {
  return makeSlideShape({
    kind: 'image',
    name: 'Picture placeholder',
    x: deck.widthIn / 2 - 2.5,
    y: deck.heightIn / 2 - 1.8,
    w: 5,
    h: 3.6,
    picturePlaceholder: true,
    text: 'Click to add picture',
  });
}

/** Replace Picture: new image, same geometry, crop and format. */
export function replacePicture(shape: SlideShape, dataUrl: string, name?: string): SlideShape {
  return {
    ...shape,
    kind: 'image',
    imageDataUrl: dataUrl,
    picturePlaceholder: false,
    name: name || shape.name,
    altText: shape.altText || name || '',
  };
}
