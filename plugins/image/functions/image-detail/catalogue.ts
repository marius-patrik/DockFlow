/**
 * Image slice 26 (§41): additional detail verification — pure rules for
 * type/shape geometry, colour table + duotone + HDR + proof presets,
 * layer bounds, painting HUD/symmetry, collaboration/a11y/i18n checks
 * and performance determinism. Server pixel work lives in
 * packages/server/src/image-detail.ts; this module is shared by panel, probes
 * and unit tests.
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface DetailCase {
  id: string;
  group: string;
  title: string;
  detail: string;
  status: 'handled' | 'partial';
  procedure: string;
}

export const DETAIL_CASES: DetailCase[] = [
  {
    id: 'variable-colour-fonts',
    group: 'Type & shapes',
    title: 'Variable font axes + colour glyphs',
    detail:
      'Axis interpolation weights and colour-glyph layer order verified as data; live glyph rendering stays with the type engine.',
    status: 'partial',
    procedure: 'detailProbe',
  },
  {
    id: 'text-on-path',
    group: 'Type & shapes',
    title: 'Text on path handles + flip',
    detail:
      'Arc-length placement, tangent angle, start/end offsets and path flip computed along a polyline.',
    status: 'handled',
    procedure: 'detailProbe',
  },
  {
    id: 'composer-hyphenation',
    group: 'Type & shapes',
    title: 'Paragraph vs single-line composer + hyphenation',
    detail:
      'Optimal-fit paragraph composer vs greedy single-line, hyphenation zone/limits/capitalised-word rule.',
    status: 'handled',
    procedure: 'detailProbe',
  },
  {
    id: 'justification-spacing',
    group: 'Type & shapes',
    title: 'Justification spacing limits',
    detail:
      'Word/letter/glyph spacing chosen inside min/desired/max; auto leading and super/subscript prefs.',
    status: 'handled',
    procedure: 'detailProbe',
  },
  {
    id: 'live-shape-geometry',
    group: 'Type & shapes',
    title: 'Live shape corner/star/dash geometry',
    detail: 'Corner-radius clamping, polygon star ratio points, stroke dash normalisation.',
    status: 'handled',
    procedure: 'shapeExport',
  },
  {
    id: 'copy-css-svg-paste',
    group: 'Type & shapes',
    title: 'Copy SVG/CSS, paste SVG',
    detail:
      'Shape to SVG, shape/type/layer-style to CSS, paste-SVG parsed to shape/path/pixels descriptor.',
    status: 'handled',
    procedure: 'parseSvgPaste',
  },
  {
    id: 'colour-table',
    group: 'Colour & tone',
    title: 'Colour Table dialog + .act',
    detail:
      'Indexed palette edit/sort by hue, luminance or popularity; Adobe .act load/save round-trip.',
    status: 'handled',
    procedure: 'exportColourTable',
  },
  {
    id: 'duotone-presets',
    group: 'Colour & tone',
    title: 'Duotone curves + presets',
    detail:
      'Monotone/duotone/tritone/quadtone ink curves with overprint colours, .ado JSON presets.',
    status: 'handled',
    procedure: 'detailReport',
  },
  {
    id: 'ink-setup-dotgain',
    group: 'Colour & tone',
    title: 'Custom CMYK ink + dot gain',
    detail: 'Ink setup save/load, gray/spot dot-gain curves applied to plate values.',
    status: 'handled',
    procedure: 'detailProbe',
  },
  {
    id: 'hdr-exposure',
    group: 'Colour & tone',
    title: '32-bit exposure + HDR histogram',
    detail:
      'Log-bin histogram over float values, negative/over-range handling, exposure preview mapping.',
    status: 'handled',
    procedure: 'detailReport',
  },
  {
    id: 'proof-presets',
    group: 'Colour & tone',
    title: 'Proof presets + colour blindness',
    detail:
      'Working CMYK, legacy Macintosh/Windows RGB, monitor RGB, internet sRGB, protan/deutan/tritan simulation.',
    status: 'handled',
    procedure: 'detailProofPreview',
  },
  {
    id: 'profile-policy',
    group: 'Colour & tone',
    title: 'Assign vs convert profile policy',
    detail: 'Per-mode (RGB/CMYK/gray) open policy with remembered exceptions.',
    status: 'handled',
    procedure: 'detailProbe',
  },
  {
    id: 'layer-bounds-reveal',
    group: 'Layers & compositing',
    title: 'Layer bounds, reveal all, trim',
    detail: 'Fully off-canvas detection, reveal-all rect, trim-to-content rect from alpha bounds.',
    status: 'handled',
    procedure: 'detailReport',
  },
  {
    id: 'gradient-dither-comp',
    group: 'Layers & compositing',
    title: 'Gradient dither + layer comps',
    detail:
      'Ordered-dither banding check; comp apply plan with partial warnings for missing/artboard state.',
    status: 'partial',
    procedure: 'detailProbe',
  },
  {
    id: 'brush-hud-symmetry',
    group: 'Painting & retouch',
    title: 'Brush HUD + symmetry/mandala',
    detail:
      'Size/hardness HUD drag geometry, angle/roundness readout, mandala rotation+mirror transform set.',
    status: 'handled',
    procedure: 'detailProbe',
  },
  {
    id: 'clone-overlay',
    group: 'Painting & retouch',
    title: 'Clone source overlay transform',
    detail: 'Overlay scale/rotate/flip/offset applied to clone source coordinates.',
    status: 'handled',
    procedure: 'detailProbe',
  },
  {
    id: 'comment-pins-versions',
    group: 'Collaboration & accessibility',
    title: 'Comment pins + version compare',
    detail: 'Pins follow layer transforms; version compare summary diff (layers/size/name).',
    status: 'partial',
    procedure: 'detailProbe',
  },
  {
    id: 'a11y-i18n-coverage',
    group: 'Collaboration & accessibility',
    title: 'Contrast, UI scale, EN/CS/SK coverage',
    detail:
      'WCAG contrast ratio, 100–200% UI-scale clipping check, string-coverage report over key sets.',
    status: 'handled',
    procedure: 'detailProbe',
  },
  {
    id: 'replay-determinism',
    group: 'Performance & reliability',
    title: 'Operation log replay determinism',
    detail: 'Canonical hash of an operation log: same log same hash, any reorder changes it.',
    status: 'handled',
    procedure: 'detailProbe',
  },
  {
    id: 'tile-memory-scratch',
    group: 'Performance & reliability',
    title: 'Memory ceiling + scratch readout',
    detail:
      'LRU tile eviction under a ceiling with graceful error before OOM; scratch usage readout.',
    status: 'handled',
    procedure: 'detailProbe',
  },
];

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function searchDetailCases(query: string): DetailCase[] {
  const q = fold(query.trim());
  if (!q) return DETAIL_CASES;
  return DETAIL_CASES.filter((c) => fold(`${c.id} ${c.group} ${c.title} ${c.detail}`).includes(q));
}

export function detailSummary() {
  return {
    cases: DETAIL_CASES.length,
    handled: DETAIL_CASES.filter((c) => c.status === 'handled').length,
    partial: DETAIL_CASES.filter((c) => c.status === 'partial').length,
    groups: [...new Set(DETAIL_CASES.map((c) => c.group))],
  };
}

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const clampDetail = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
