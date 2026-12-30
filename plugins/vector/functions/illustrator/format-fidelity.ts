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

export const SVG_UNSUPPORTED = [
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

export const CATEGORY_KEYS: Record<RoundTripCategory, string[]> = {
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

export interface RoundTripDiff {
  identical: boolean;
  fidelityScore: number;
  categories: { category: RoundTripCategory; changed: boolean; detail: string }[];
  changes: string[];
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

export interface PlacedFileEntry {
  format: string;
  link: boolean;
  embed: boolean;
  editOriginal: boolean;
  notes: string;
}

export const FORMAT_FIDELITY_CATALOGUE = FORMAT_MATRIX.map((f) => ({
  id: f.id,
  label: f.label,
  read: f.read,
  write: f.write,
  gate: f.gate ?? null,
}));
