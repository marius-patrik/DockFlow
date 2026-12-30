/** Parity §26 file formats & round-trip fidelity depth (slice 32).
 * Pure catalogue/audit/diff engine over the slice-7 codecs: the format
 * matrix states read/write status honestly (decision-gated decoders are
 * status-only), SVG audit names unsupported constructs before import,
 * round-trip diff itemises every structural change per category, and
 * canonical serialisation makes identical documents byte-identical. */

export type FormatStatus = 'full' | 'partial' | 'status-only' | 'unsupported';

export interface FormatEntry {
  id: string;
  label: string;
  extensions: string[];
  read: FormatStatus;
  write: FormatStatus;
  notes: string;
  gate?: string;
}

export const FORMAT_MATRIX: FormatEntry[] = [
  {
    id: 'ai',
    label: 'Adobe Illustrator',
    extensions: ['ai'],
    read: 'full',
    write: 'full',
    notes:
      'PDF-based AI artwork extraction; legacy EPS-based AI via server conversion; write is PDF-compatible with private editing data.',
  },
  {
    id: 'ait',
    label: 'Illustrator Template',
    extensions: ['ait'],
    read: 'full',
    write: 'full',
    notes: 'Template export + open via the .ai path.',
  },
  {
    id: 'eps',
    label: 'Encapsulated PostScript',
    extensions: ['eps'],
    read: 'partial',
    write: 'full',
    notes:
      'DSC EPS write (CMYK/spot/marks, transparency flattened + stated); operator-subset read with itemised report.',
  },
  {
    id: 'svg',
    label: 'Scalable Vector Graphics',
    extensions: ['svg'],
    read: 'full',
    write: 'full',
    notes:
      'Paths, gradients, patterns, text, symbols, masks, blend modes, CSS style attributes; Dockflow defs round-trip exactly via data attributes + metadata.',
  },
  {
    id: 'svgz',
    label: 'Compressed SVG',
    extensions: ['svgz'],
    read: 'full',
    write: 'full',
    notes: 'gzip export + content-detected import.',
  },
  {
    id: 'pdf',
    label: 'Portable Document Format',
    extensions: ['pdf'],
    read: 'partial',
    write: 'partial',
    notes:
      'Seven presets server-rendered; read extracts page-1 paths/colour/text, images/shadings approximated + reported; thumbnails/layers/security/tagged pending.',
  },
  {
    id: 'dxf',
    label: 'AutoCAD DXF',
    extensions: ['dxf'],
    read: 'partial',
    write: 'partial',
    notes:
      'R2000 LWPOLYLINE/TEXT write; LINE/POLYLINE/CIRCLE/ARC/TEXT/SPLINE read; layers as groups.',
  },
  {
    id: 'dwg',
    label: 'AutoCAD DWG',
    extensions: ['dwg'],
    read: 'partial',
    write: 'status-only',
    notes:
      'Read via LibreDWG dwg2dxf server-side (DWG -> DXF -> DXF importer; needs dwg2dxf installed or DWG2DXF_BIN set, fails closed otherwise); no DWG writer, DXF is the write path.',
  },
  {
    id: 'png',
    label: 'PNG',
    extensions: ['png'],
    read: 'full',
    write: 'full',
    notes: 'Raster export at scale with alpha via sharp; placed-file embed/link.',
  },
  {
    id: 'jpeg',
    label: 'JPEG',
    extensions: ['jpg', 'jpeg'],
    read: 'full',
    write: 'full',
    notes: 'Raster export at scale via sharp.',
  },
  {
    id: 'tiff',
    label: 'TIFF',
    extensions: ['tif', 'tiff'],
    read: 'full',
    write: 'full',
    notes: 'Raster export at scale via sharp.',
  },
  {
    id: 'webp',
    label: 'WebP',
    extensions: ['webp'],
    read: 'full',
    write: 'full',
    notes: 'Raster export at scale via sharp.',
  },
  {
    id: 'gif',
    label: 'GIF',
    extensions: ['gif'],
    read: 'full',
    write: 'full',
    notes: 'Raster export at scale via sharp.',
  },
  {
    id: 'psd',
    label: 'Photoshop PSD',
    extensions: ['psd'],
    read: 'partial',
    write: 'partial',
    notes:
      'Layered write via pure PSD codec: 8-bit RGB/RGBA RLE, one full-canvas layer per top-level layer (name/opacity/visibility) + merged composite, wired into exportRaster + Prepress panel; losses named: sublayers flattened into their top-level layer, blend modes write as normal, text/vector rasterised per layer, no CMYK/16-bit/PSB/masks/effects. Read via image pipeline + 8-bit RGB raw/RLE decode in raster-codecs.',
  },
  {
    id: 'bmp',
    label: 'BMP',
    extensions: ['bmp'],
    read: 'partial',
    write: 'full',
    notes:
      'Raster export 24/32bpp (alpha) via pure BMP codec (sharp has no BMP encoder); 24/32bpp uncompressed decode in raster-codecs.',
  },
  {
    id: 'tga',
    label: 'TGA',
    extensions: ['tga'],
    read: 'partial',
    write: 'full',
    notes:
      'Raster export raw/RLE 24/32bpp via pure TGA codec; decode type 2/3/10/11 in raster-codecs.',
  },
  {
    id: 'emf',
    label: 'Windows EMF',
    extensions: ['emf'],
    read: 'status-only',
    write: 'status-only',
    notes: 'Legacy Windows metafile; status documented, no codec.',
    gate: 'Legacy metafile decoder decision.',
  },
  {
    id: 'wmf',
    label: 'Windows WMF',
    extensions: ['wmf'],
    read: 'status-only',
    write: 'status-only',
    notes: 'Legacy Windows metafile; status documented, no codec.',
    gate: 'Legacy metafile decoder decision.',
  },
  {
    id: 'cgm',
    label: 'CGM',
    extensions: ['cgm'],
    read: 'status-only',
    write: 'unsupported',
    notes: 'Legacy import status documented; no codec.',
    gate: 'Legacy import decoder decision.',
  },
  {
    id: 'dcs',
    label: 'DCS',
    extensions: ['dcs'],
    read: 'status-only',
    write: 'unsupported',
    notes: 'Legacy separation format; status documented, no codec.',
    gate: 'Legacy import decoder decision.',
  },
  {
    id: 'pict',
    label: 'PICT',
    extensions: ['pict', 'pct'],
    read: 'status-only',
    write: 'unsupported',
    notes: 'Legacy Macintosh format; status documented, no codec.',
    gate: 'Legacy import decoder decision.',
  },
  {
    id: 'fxg',
    label: 'FXG (Flash XML)',
    extensions: ['fxg'],
    read: 'status-only',
    write: 'status-only',
    notes: 'Legacy Flash XML; status documented, no codec.',
    gate: 'Legacy FXG decoder decision.',
  },
];

export function formatEntry(idOrExtension: string): FormatEntry | null {
  const key = idOrExtension.toLowerCase().replace(/^\./, '');
  return FORMAT_MATRIX.find((f) => f.id === key || f.extensions.includes(key)) ?? null;
}

export function legacyStatus(id: string): FormatEntry | null {
  const entry = formatEntry(id);
  return entry && (entry.read === 'status-only' || entry.write === 'status-only') ? entry : null;
}

/** Content sniffing wins over the file name: magic bytes first. */
export function detectFormat(
  bytes: Uint8Array,
  fileName = '',
): { format: string; via: 'magic' | 'extension' | 'unknown'; entry: FormatEntry | null } {
  const head = new TextDecoder('latin1').decode(bytes.slice(0, 512));
  const magic: [string, boolean][] = [
    ['pdf', head.startsWith('%PDF-')],
    ['eps', head.startsWith('%!PS')],
    ['png', bytes[0] === 0x89 && bytes[1] === 0x50],
    ['jpeg', bytes[0] === 0xff && bytes[1] === 0xd8],
    ['gif', head.startsWith('GIF8')],
    ['webp', head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP'],
    ['tiff', head.startsWith('II*\0') || head.startsWith('MM\0*')],
    ['psd', head.startsWith('8BPS')],
    ['bmp', head.startsWith('BM')],
    [
      'tga',
      bytes.length >= 26 &&
        new TextDecoder('latin1').decode(bytes.slice(-18)) === 'TRUEVISION-XFILE.\0',
    ],
    ['svgz', bytes[0] === 0x1f && bytes[1] === 0x8b],
    ['dwg', /^AC10\d\d/.test(head)],
    ['dxf', /(^|\n)\s*SECTION\s*\n/.test(head) || head.includes('AutoCAD Binary DXF')],
    ['svg', /<svg[\s>]/.test(head)],
    ['fxg', /<fxg[\s>]|xmlns[^>]*fxg/.test(head)],
  ];
  for (const [format, hit] of magic) {
    if (hit) return { format, via: 'magic', entry: formatEntry(format) };
  }
  const ext = fileName.split('.').pop() ?? '';
  const entry = formatEntry(ext);
  if (entry) return { format: entry.id, via: 'extension', entry };
  return { format: 'unknown', via: 'unknown', entry: null };
}

export interface SvgAudit {
  paths: number;
  gradients: number;
  patterns: number;
  texts: number;
  symbols: number;
  masks: number;
  blendModes: string[];
  cssRules: number;
  unsupported: string[];
}

const SVG_UNSUPPORTED = [
  'foreignObject',
  'script',
  'animate',
  'animateTransform',
  'animateMotion',
  'filter',
  'meshgradient',
  'hatch',
  'solidcolor',
];

export function auditSvg(svg: string): SvgAudit {
  const count = (tag: string) => (svg.match(new RegExp(`<${tag}[\\s>/]`, 'gi')) ?? []).length;
  const blends = new Set<string>();
  for (const m of svg.matchAll(/mix-blend-mode\s*:\s*([a-z-]+)/gi)) blends.add(m[1] ?? '');
  return {
    paths:
      count('path') +
      count('rect') +
      count('circle') +
      count('ellipse') +
      count('line') +
      count('polygon') +
      count('polyline'),
    gradients: count('linearGradient') + count('radialGradient'),
    patterns: count('pattern'),
    texts: count('text'),
    symbols: count('symbol') + count('use'),
    masks: count('mask') + count('clipPath'),
    blendModes: [...blends].sort(),
    cssRules: (svg.match(/<style[\s>]/gi) ?? []).length,
    unsupported: SVG_UNSUPPORTED.filter((tag) => count(tag) > 0),
  };
}

/** Deterministic canonical JSON: sorted keys, stable number rounding. */
export function canonicalSerialize(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number') {
      const rounded = Math.round(value * 1e6) / 1e6;
      return JSON.stringify(Object.is(rounded, -0) ? 0 : rounded);
    }
    return JSON.stringify(value) ?? 'null';
  }
  if (Array.isArray(value)) return `[${value.map(canonicalSerialize).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalSerialize(v)}`).join(',')}}`;
}

export function contentHash(value: unknown): string {
  const text = typeof value === 'string' ? value : canonicalSerialize(value);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export const ROUND_TRIP_CATEGORIES = [
  'paths',
  'appearance',
  'colour',
  'gradients',
  'patterns',
  'brushes',
  'symbols',
  'type',
  'layers',
  'artboards',
  'guides',
  'placed',
  'masks',
  'effects',
  'libraries',
  'metadata',
] as const;
export type RoundTripCategory = (typeof ROUND_TRIP_CATEGORIES)[number];

const CATEGORY_KEYS: Record<RoundTripCategory, string[]> = {
  paths: ['nodes'],
  appearance: ['defaultAppearance'],
  colour: ['swatches', 'colorGroups', 'colorMode', 'recentColors'],
  gradients: [],
  patterns: [],
  brushes: ['brushes', 'widthProfiles'],
  symbols: ['symbols'],
  type: ['characterStyles', 'paragraphStyles'],
  layers: ['layers', 'layerComps', 'activeLayerId'],
  artboards: ['artboards', 'activeArtboardId', 'bleed'],
  guides: ['guides', 'viewPrefs'],
  placed: [],
  masks: [],
  effects: ['rasterEffectsResolution'],
  libraries: ['graphicStyles', 'variables', 'dataSets', 'actions', 'persistentSwatchLibraries'],
  metadata: ['metadata', 'name'],
};

function nodeKinds(doc: Record<string, unknown>, kinds: string[]): unknown[] {
  const nodes = Array.isArray(doc.nodes) ? doc.nodes : [];
  return nodes.filter(
    (n) => n && typeof n === 'object' && kinds.includes(String((n as { kind?: unknown }).kind)),
  );
}

function categorySlice(doc: Record<string, unknown>, category: RoundTripCategory): unknown {
  if (category === 'paths') return nodeKinds(doc, ['path', 'shape', 'group']);
  if (category === 'type')
    return { styles: CATEGORY_KEYS.type.map((k) => doc[k]), text: nodeKinds(doc, ['text']) };
  if (category === 'placed') return nodeKinds(doc, ['image', 'placed']);
  if (category === 'masks') return nodeKinds(doc, ['mask', 'clip']);
  if (
    category === 'gradients' ||
    category === 'patterns' ||
    category === 'appearance' ||
    category === 'effects'
  ) {
    const text = canonicalSerialize(doc.nodes ?? []);
    const needle =
      category === 'gradients'
        ? 'gradient'
        : category === 'patterns'
          ? 'pattern'
          : category === 'appearance'
            ? 'appearance'
            : 'effect';
    return { occurrences: text.split(needle).length - 1, hash: contentHash(text) };
  }
  return CATEGORY_KEYS[category].map((k) => doc[k]);
}

export interface RoundTripDiff {
  identical: boolean;
  fidelityScore: number;
  categories: { category: RoundTripCategory; changed: boolean; detail: string }[];
  changes: string[];
}

/** Structural before/after comparison: every changed category named. */
export function roundTripDiff(before: unknown, after: unknown): RoundTripDiff {
  const a = (before ?? {}) as Record<string, unknown>;
  const b = (after ?? {}) as Record<string, unknown>;
  const categories = ROUND_TRIP_CATEGORIES.map((category) => {
    const left = canonicalSerialize(categorySlice(a, category));
    const right = canonicalSerialize(categorySlice(b, category));
    const changed = left !== right;
    return {
      category,
      changed,
      detail: changed
        ? `${category}: ${contentHash(left)} → ${contentHash(right)}`
        : `${category}: identical`,
    };
  });
  const changedCount = categories.filter((c) => c.changed).length;
  return {
    identical: changedCount === 0,
    fidelityScore: Math.round(((categories.length - changedCount) / categories.length) * 100),
    categories,
    changes: categories.filter((c) => c.changed).map((c) => c.detail),
  };
}

export interface ImportReportSummary {
  total: number;
  fonts: string[];
  effects: string[];
  colours: string[];
  approximations: string[];
  other: string[];
  severity: 'clean' | 'noted' | 'lossy';
  summary: string;
}

/** Categorise an import conversion report; nothing is dropped silently. */
export function summariseImportReport(conversions: string[]): ImportReportSummary {
  const buckets: Record<'fonts' | 'effects' | 'colours' | 'approximations' | 'other', string[]> = {
    fonts: [],
    effects: [],
    colours: [],
    approximations: [],
    other: [],
  };
  for (const line of conversions) {
    const lower = line.toLowerCase();
    if (/font|typeface|glyph/.test(lower)) buckets.fonts.push(line);
    else if (/effect|shadow|blur|expand/.test(lower)) buckets.effects.push(line);
    else if (/colou?r|spot|cmyk|rgb|icc|profile/.test(lower)) buckets.colours.push(line);
    else if (/approx|flatten|substitut|convert|unsupported|dropped|ignored/.test(lower))
      buckets.approximations.push(line);
    else buckets.other.push(line);
  }
  const lossy = buckets.approximations.length > 0;
  return {
    total: conversions.length,
    ...buckets,
    severity: conversions.length === 0 ? 'clean' : lossy ? 'lossy' : 'noted',
    summary:
      conversions.length === 0
        ? 'Import clean: no conversions.'
        : `Import report: ${conversions.length} item(s) — ${buckets.fonts.length} fonts, ${buckets.effects.length} effects, ${buckets.colours.length} colours, ${buckets.approximations.length} approximations, ${buckets.other.length} other.`,
  };
}

export interface ClipboardFormat {
  id: string;
  mime: string;
  fidelity: 'native' | 'editable' | 'rendered';
  notes: string;
}

export const CLIPBOARD_FORMATS: [
  ClipboardFormat,
  ClipboardFormat,
  ClipboardFormat,
  ClipboardFormat,
  ...ClipboardFormat[],
] = [
  {
    id: 'native-json',
    mime: 'application/vnd.dockflow-vector+json',
    fidelity: 'native',
    notes: 'AICB-equivalent: full appearance stacks, live effects, symbols.',
  },
  {
    id: 'svg',
    mime: 'image/svg+xml',
    fidelity: 'editable',
    notes: 'Paths/gradients/patterns/text/symbols/masks/blend modes + CSS.',
  },
  {
    id: 'pdf',
    mime: 'application/pdf',
    fidelity: 'editable',
    notes: 'PDF artwork with private editing data (preserve-editing).',
  },
  {
    id: 'png',
    mime: 'image/png',
    fidelity: 'rendered',
    notes: 'Rendered appearance at export scale with alpha.',
  },
];

export function bestClipboardFormat(target: string): ClipboardFormat {
  if (target === 'dockflow') return CLIPBOARD_FORMATS[0];
  if (target === 'vector-editor') return CLIPBOARD_FORMATS[1];
  if (target === 'print') return CLIPBOARD_FORMATS[2];
  return CLIPBOARD_FORMATS[3];
}

export interface PlacedFileEntry {
  format: string;
  link: boolean;
  embed: boolean;
  editOriginal: boolean;
  notes: string;
}

export function placedFileMatrix(): PlacedFileEntry[] {
  return FORMAT_MATRIX.filter((f) => f.read !== 'unsupported').map((f) => ({
    format: f.id,
    link: f.read === 'full' || f.read === 'partial',
    embed: f.read === 'full' || f.read === 'partial',
    editOriginal: f.read === 'full' && f.write === 'full',
    notes: f.read === 'status-only' ? `Status-only: ${f.gate ?? 'no codec wired.'}` : f.notes,
  }));
}

export const FORMAT_FIDELITY_CATALOGUE = FORMAT_MATRIX.map((f) => ({
  id: f.id,
  label: f.label,
  read: f.read,
  write: f.write,
  gate: f.gate ?? null,
}));
