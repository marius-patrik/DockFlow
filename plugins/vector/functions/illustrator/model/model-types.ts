import type { VectorNode } from './model-entities';

export interface Vec {
  x: number;
  y: number;
}
export interface Anchor {
  point: Vec;
  inHandle?: Vec | undefined;
  outHandle?: Vec | undefined;
  smooth?: boolean | undefined;
}
export interface Subpath {
  anchors: Anchor[];
  closed: boolean;
}
/** The 16 Illustrator transparency blend modes (parity §16). */
export type BlendMode =
  | 'normal'
  | 'darken'
  | 'multiply'
  | 'color-burn'
  | 'lighten'
  | 'screen'
  | 'color-dodge'
  | 'overlay'
  | 'soft-light'
  | 'hard-light'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';
export const BLEND_MODES: BlendMode[] = [
  'normal',
  'darken',
  'multiply',
  'color-burn',
  'lighten',
  'screen',
  'color-dodge',
  'overlay',
  'soft-light',
  'hard-light',
  'difference',
  'exclusion',
  'hue',
  'saturation',
  'color',
  'luminosity',
];
export interface GradientStop {
  offset: number; // 0..1
  color: string;
  opacity: number; // 0..1
  swatchId?: string | undefined;
  /** Midpoint diamond position between this stop and the next (0..1). */
  midpoint?: number | undefined;
  /** Tint % of a linked global/spot swatch (spot identity preserved). */
  tint?: number | undefined;
}
/** Freeform gradient colour point, bounds-normalised (parity §8). */
export interface FreeformPoint {
  id: string;
  x: number;
  y: number;
  color: string;
  opacity: number;
  swatchId?: string | undefined;
}
export interface FreeformLine {
  id: string;
  stops: FreeformPoint[];
}
/** Gradient mesh point on a rows x cols grid, bounds-normalised. */
export interface MeshPoint {
  id: string;
  x: number;
  y: number;
  color: string;
  opacity: number;
  swatchId?: string | undefined;
  /** Falloff handle offsets from the point (bounds-normalised). */
  handleIn?: { x: number; y: number } | undefined;
  handleOut?: { x: number; y: number } | undefined;
}
export interface GradientPaint {
  type: 'gradient';
  gradientType: 'linear' | 'radial' | 'freeform' | 'mesh';
  angle: number; // degrees, linear direction
  aspectRatio: number; // radial ellipse ratio
  stops: GradientStop[];
  /** Annotator endpoints, bounds-normalised; angle stays in sync. */
  vector?: { x1: number; y1: number; x2: number; y2: number } | undefined;
  /** Radial focal point, bounds-normalised. */
  focal?: { x: number; y: number } | undefined;
  dither?: boolean | undefined;
  /** Gradient-on-stroke mapping (parity §8). */
  strokeMode?: 'within' | 'along' | 'across' | undefined;
  freeform?:
    | { mode: 'points' | 'lines'; spread: number; points: FreeformPoint[]; lines: FreeformLine[] }
    | undefined;
  mesh?: { rows: number; cols: number; points: MeshPoint[] } | undefined;
}
export type PatternMotif = 'stripes' | 'dots' | 'checker' | 'crosshatch' | 'grid';
export type PatternTileType = 'grid' | 'brick-row' | 'brick-column' | 'hex-column' | 'hex-row';
export interface PatternPaint {
  type: 'pattern';
  motif: PatternMotif;
  foreground: string;
  background: string | null;
  scale: number; // tile size in points
  rotation: number; // degrees
  offsetX: number;
  offsetY: number;
  /** Pattern Options tile type (§8); absent = grid. */
  tileType?: PatternTileType | undefined;
  tileWidth?: number | undefined;
  tileHeight?: number | undefined;
  /** Overlap: front copies paint over neighbours (default true). */
  overlapFront?: boolean | undefined;
  /** Pattern swatch this paint references; swatch edits propagate. */
  swatchId?: string | undefined;
  /** Pattern-maker artwork snapshot (tile-local nodes). */
  artwork?: VectorNode[] | undefined;
  scaleX?: number | undefined;
  scaleY?: number | undefined;
  /** Pattern editing mode options. */
  editing?: { dimCopies: boolean; showTileEdge: boolean; copies: number; fade: number } | undefined;
}
export type Paint =
  | { type: 'none' }
  | { type: 'solid'; color: string; swatchId?: string | undefined; tint?: number | undefined }
  | GradientPaint
  | PatternPaint;
export type Arrowhead = 'none' | 'triangle' | 'circle' | 'diamond' | 'bar';
/** Width-tool point (parity §11): position 0..1 along the stroke. */
export interface WidthPoint {
  position: number;
  /** Total width in points at this position. */
  width: number;
  /** Asymmetric sides (Alt-drag); absent = width split evenly. */
  leftWidth?: number | undefined;
  rightWidth?: number | undefined;
}
export interface StrokeStyle {
  weight: number;
  cap: 'butt' | 'round' | 'projecting';
  join: 'miter' | 'round' | 'bevel';
  miterLimit: number;
  dash: number[]; // dash/gap sequence, empty = solid
  dashOffset: number;
  /** Align dashes to corners/endpoints, adjusting lengths to fit (§9). */
  dashAlign?: 'none' | 'corners' | undefined;
  align: 'center' | 'inside' | 'outside';
  arrowStart: Arrowhead;
  arrowEnd: Arrowhead;
  arrowScale: number;
  /** Variable-width profile points; absent/empty = uniform weight. */
  widthPoints?: WidthPoint[] | undefined;
  /** Named width profile the points came from (§9 preset). */
  widthProfile?: string | undefined;
  /** Stylus pressure samples (0..1) captured by the paintbrush tool. */
  pressureSamples?: number[] | undefined;
}
/** One row of the appearance stack; items are stored top-first (panel order). */
export interface AppearanceItem {
  id: string;
  kind: 'fill' | 'stroke';
  paint: Paint;
  opacity: number;
  blendMode: BlendMode;
  visible: boolean;
  stroke?: StrokeStyle | undefined;
  /** Brush definition applied to this stroke item (parity §11). */
  brushId?: string | undefined;
  /** Overprint this fill/stroke in print output (Attributes panel, §21). */
  overprint?: boolean | undefined;
}
/** Warp styles (parity §14/§17): the 15 Illustrator warp presets. */
export type WarpStyle =
  | 'arc'
  | 'arc-lower'
  | 'arc-upper'
  | 'arch'
  | 'bulge'
  | 'flag'
  | 'fish'
  | 'fisheye'
  | 'inflate'
  | 'rise'
  | 'shell-lower'
  | 'shell-upper'
  | 'squeeze'
  | 'twist'
  | 'wave';
export const WARP_STYLES: WarpStyle[] = [
  'arc',
  'arc-lower',
  'arc-upper',
  'arch',
  'bulge',
  'flag',
  'fish',
  'fisheye',
  'inflate',
  'rise',
  'shell-lower',
  'shell-upper',
  'squeeze',
  'twist',
  'wave',
];
/**
 * Live effect (parity §17): one row of the appearance effect stack.
 * Parameters only — evaluation (evaluate.ts via effects.ts) derives the
 * rendered geometry, so editing a parameter re-renders in place and
 * Expand Appearance bakes the result. Bend/amount fields are percent
 * (-100..100) unless noted; distances are points.
 */
/** 3D and Materials / classic 3D parameters (parity §17, slice 9). */
export interface ThreeDParams {
  /** Extrude depth / inflate depth, points. */
  depth: number;
  bevelHeight: number;
  bevelShape: 'none' | 'round' | 'angle';
  cap: boolean;
  /** Perspective foreshortening, 0..100. */
  perspective: number;
  rotationX: number; // degrees
  rotationY: number;
  rotationZ: number;
  /** Revolve sweep, degrees 0..360. */
  revolveAngle: number;
  /** Revolve axis offset from the profile's left edge, points. */
  offset: number;
  /** Inflate volume, percent 0..100. */
  volume: number;
  surface: 'wireframe' | 'no-shading' | 'diffuse' | 'plastic';
  output: 'vector' | 'raster';
  /** Lighting: intensity percent, azimuth degrees, elevation degrees. */
  lightingIntensity: number;
  lightingAngle: number;
  lightingElevation: number;
  /** Material: roughness / metalness, percent 0..100. */
  materialRoughness: number;
  materialMetalness: number;
  /** Map-art symbol placed on the front surface (classic 3D). */
  mapArtSymbolId?: string | undefined;
  /** Position preset name that produced the rotation (classic 3D). */
  positionPreset?: string | undefined;
}
export type LiveEffect = { id: string; visible: boolean } & (
  | { kind: 'warp'; style: WarpStyle; bend: number; horizontal: number; vertical: number }
  | { kind: 'pucker-bloat'; amount: number }
  | { kind: 'roughen'; size: number; detail: number; points: 'smooth' | 'corner'; seed: number }
  | { kind: 'tweak'; horizontal: number; vertical: number; seed: number }
  | { kind: 'twist'; angle: number }
  | { kind: 'zigzag'; size: number; ridges: number; points: 'smooth' | 'corner' }
  | {
      kind: 'transform';
      copies: number;
      moveX: number;
      moveY: number;
      scaleX: number; // percent
      scaleY: number; // percent
      rotate: number; // degrees per copy
      reflectX: boolean;
      reflectY: boolean;
      random: boolean;
      seed: number;
      /** 3×3 reference point 0..8 (§14); absent = centre. */
      referencePoint?: number | undefined;
    }
  | { kind: 'free-distort'; corners: [Vec, Vec, Vec, Vec] } // normalised TL TR BR BL
  | {
      kind: 'convert-to-shape';
      shape: 'rectangle' | 'rounded-rectangle' | 'ellipse';
      mode: 'absolute' | 'relative';
      width: number;
      height: number;
      radius: number;
    }
  | { kind: 'round-corners'; radius: number }
  | { kind: 'offset-path'; offset: number; join: 'round' | 'miter' | 'bevel' }
  | { kind: 'outline-object' }
  | { kind: 'outline-stroke' }
  | { kind: 'crop-marks'; offset: number; length: number }
  | {
      kind: 'drop-shadow';
      opacity: number;
      offsetX: number;
      offsetY: number;
      blur: number;
      color: string;
      blendMode: BlendMode;
    }
  | { kind: 'inner-glow' | 'outer-glow'; opacity: number; blur: number; color: string }
  | { kind: 'feather'; radius: number }
  | {
      kind: 'scribble';
      angle: number;
      overlap: number; // percent
      variation: number; // percent
      strokeWidth: number;
      curviness: number; // percent
      spacing: number;
      seed: number;
    }
  | { kind: 'add-arrowheads'; start: Arrowhead; end: Arrowhead; scale: number }
  | {
      kind: 'puppet-warp';
      /** Pins in normalised bounds coords: rest position → moved position. */
      pins: { from: Vec; to: Vec; depth?: number | undefined }[];
      density: 'fewer' | 'normal' | 'more';
      expansion: number;
      showMesh: boolean;
    }
  | {
      kind: 'rasterize';
      colorModel: 'rgb' | 'cmyk' | 'grayscale' | 'bitmap';
      resolution: number; // ppi
      background: 'white' | 'black' | 'transparent';
      antiAlias: 'none' | 'art-optimized' | 'type-optimized';
    }
  | { kind: 'svg-filter'; name: string; xml?: string | undefined }
  | ({ kind: '3d-extrude' } & ThreeDParams)
  | ({ kind: '3d-revolve' } & ThreeDParams)
  | ({ kind: '3d-inflate' } & ThreeDParams)
  | ({ kind: '3d-rotate' } & ThreeDParams)
);
export type LiveEffectKind = LiveEffect['kind'];
/** Envelope Distort spec on a group (parity §14). */
export interface EnvelopeSpec {
  mode: 'warp' | 'mesh' | 'top-object';
  style: WarpStyle;
  bend: number;
  horizontal: number;
  vertical: number;
  rows: number;
  columns: number;
  /** Mesh control offsets, normalised, (rows+1)×(columns+1) row-major. */
  meshPoints: Vec[];
  fidelity: number; // percent
  preserveShape: boolean;
  distortAppearance: boolean;
  distortPattern: boolean;
  distortGradient: boolean;
  /** Top-object envelope artwork snapshot (canvas coords). */
  topSubpaths?: Subpath[] | undefined;
}
/** Blend spec on a group of two source objects (parity §14). */
export interface BlendSpec {
  spacing: 'smooth-color' | 'specified-steps' | 'specified-distance';
  steps: number;
  distance: number;
  orientation: 'page' | 'path';
  /** Custom spine path (canvas coords); absent = straight centre line. */
  spine?: Subpath[] | undefined;
  reverseSpine?: boolean | undefined;
  /**
   * Blend-tool anchor correspondence: the anchor clicked on each source
   * (subpath + anchor index) becomes the start point intermediates morph
   * from. Absent = both sources start at their first anchor.
   */
  anchorStart?:
    | {
        first: { subpath: number; anchor: number };
        second: { subpath: number; anchor: number };
      }
    | undefined;
}
/** Repeat spec on a group holding the source artwork (parity §14). */
export interface RepeatSpec {
  mode: 'radial' | 'grid' | 'mirror';
  count: number;
  radius: number;
  angle: number; // degrees swept (radial) / mirror axis angle
  rows: number;
  columns: number;
  spacingX: number;
  spacingY: number;
  mirrorOffset: number;
  brushId?: string | undefined;
}
export interface Appearance {
  items: AppearanceItem[];
  opacity: number;
  /** Live-effect stack, applied in array order (parity §17). */
  effects?: LiveEffect[] | undefined;
  /** Object-level blend mode (Transparency panel); items keep their own. */
  blendMode?: BlendMode | undefined;
  /** Isolate blending: children blend only within the group/layer. */
  isolateBlending?: boolean | undefined;
  /** Knockout group: children punch through each other. */
  knockoutGroup?: boolean | undefined;
  /** Knockout shape: this object knocks out in a knockout group. */
  knockout?: boolean | undefined;
  /**
   * Unified panel stacking order (§7), top-first: appearance-item ids
   * and live-effect ids interleaved. Absent = derived order (items
   * top-first, then effects). Relative item/effect array order stays
   * in sync, so renderers reading only items/effects honour it.
   */
  stackOrder?: string[] | undefined;
  /** Graphic style this appearance is linked to (§7); break-link clears. */
  graphicStyleId?: string | undefined;
}
export type SwatchColorMode = 'cmyk' | 'rgb' | 'hsb' | 'web' | 'lab' | 'grayscale';
export interface Swatch {
  id: string;
  name: string;
  color: string;
  kind: 'process' | 'spot' | 'gradient' | 'pattern';
  global: boolean;
  group?: string | undefined;
  paint?: Paint | undefined; // gradient/pattern swatches carry their paint
  /** Colour definition mode (§8); `values` are in that mode, `color`
   * stays the resolved hex every renderer reads. */
  colorMode?: SwatchColorMode | undefined;
  values?: number[] | undefined;
  /** Spot proofing alternate (Lab or CMYK values). */
  alternate?: { mode: 'lab' | 'cmyk'; values: number[] } | undefined;
  /** Tint swatch: percentage of a global/spot parent, resolved live. */
  tintOf?: string | undefined;
  tint?: number | undefined;
  /** Registration colour: prints on all plates. */
  registration?: boolean | undefined;
  /** Library set this swatch was opened from (§8 libraries). */
  library?: string | undefined;
}
/** Named colour group (§8); harmony-linked groups regenerate member
 * colours from the first member by harmony rule. */
export interface ColorGroup {
  id: string;
  name: string;
  swatchIds: string[];
  harmony?: string | undefined;
}
export interface GraphicStyle {
  id: string;
  name: string;
  appearance: Appearance;
  builtin?: boolean | undefined;
  /** Library set the style belongs to (§7 libraries). */
  library?: string | undefined;
  /** Style options: default apply behaviour; Alt-click inverts it. */
  applyScope?: 'replace' | 'add' | undefined;
}
/** Character attributes (slice 4, Type). Sizes in points unless noted. */
export interface CharacterAttrs {
  fontFamily: string;
  fontSize: number;
  /** Leading in points; 0 = auto (1.2 × fontSize). */
  leading: number;
  /** Extra advance per glyph, thousandths of an em (Illustrator tracking). */
  tracking: number;
  baselineShift: number;
  horizontalScale: number; // percent
  verticalScale: number; // percent
  rotation: number; // degrees, per character
  caps: 'none' | 'all' | 'small';
  position: 'normal' | 'superscript' | 'subscript';
  underline: boolean;
  strikethrough: boolean;
  /** Named style within the family (Regular/Bold/…), searchable in panel. */
  fontStyle?: string | undefined;
  underlineColor?: string | undefined;
  underlineOffset?: number | undefined; // points below baseline
  strikethroughColor?: string | undefined;
  strikethroughOffset?: number | undefined; // points above baseline
  kerning: 'metrics' | 'optical' | 'manual';
  /** OpenType feature tags forced on/off, e.g. { liga: true, frac: true }. */
  features: Record<string, boolean>;
  /** Variable-font axis values by tag, e.g. { wght: 650 }. */
  variations: Record<string, number>;
}
export type ParagraphAlign =
  | 'left'
  | 'center'
  | 'right'
  | 'justify-last-left'
  | 'justify-last-center'
  | 'justify-last-right'
  | 'justify-all';
export interface ParagraphAttrs {
  align: ParagraphAlign;
  firstLineIndent: number;
  leftIndent: number;
  rightIndent: number;
  spaceBefore: number;
  spaceAfter: number;
  hyphenate: boolean;
  /** BCP-47-ish language for hyphenation/shaping: en, cs, sk, … */
  language: string;
  list: 'none' | 'bullet' | 'number';
  /** Optical margin alignment (Roman hanging punctuation). */
  hangingPunctuation: boolean;
  /** Adobe Paragraph Composer (optimum-fit) vs Single-line (greedy). */
  composer?: 'paragraph' | 'single-line' | undefined;
  hyphenation?: HyphenationOptions | undefined;
  justification?: JustificationOptions | undefined;
  keep?: KeepOptions | undefined;
  tabs?: TabStop[] | undefined;
}
export interface HyphenationOptions {
  wordsLongerThan: number;
  afterFirst: number;
  beforeLast: number;
  hyphenLimit: number; // max consecutive hyphenated lines, 0 = no limit
  hyphenationZone: number; // points
  /** 0 = better spacing … 1 = fewer hyphens. */
  slider: number;
  hyphenateCapitalised: boolean;
}
export interface JustificationOptions {
  wordSpacingMin: number; // percent
  wordSpacingDesired: number;
  wordSpacingMax: number;
  letterSpacingMin: number; // percent of em ×100
  letterSpacingDesired: number;
  letterSpacingMax: number;
  glyphScalingMin: number; // percent
  glyphScalingDesired: number;
  glyphScalingMax: number;
  autoLeadingPercent: number;
  singleWordJustify: 'left' | 'center' | 'right' | 'justify-all';
}
export interface KeepOptions {
  keepWithNext: number; // lines
  keepLinesTogether: boolean;
  widowControl: number; // min lines at top of next frame
  orphanControl: number; // min lines at bottom of frame
}
export interface TabStop {
  position: number; // points from left indent
  align: 'left' | 'center' | 'right' | 'decimal';
  leader?: string | undefined;
  repeat?: boolean | undefined;
}
/** Type Area Options dialog state (parity §10). */
export interface TypeAreaOptions {
  rows: number;
  columns: number;
  rowGutter: number;
  columnGutter: number;
  insetSpacing: number;
  firstBaseline: 'ascent' | 'cap-height' | 'leading' | 'x-height' | 'em-box' | 'fixed';
  firstBaselineMin: number;
  autoSize: 'none' | 'height' | 'width' | 'both';
  flow: 'rows-first' | 'columns-first';
}
/** Text wrap around an object (parity §10). */
export interface TextWrapOptions {
  /** Node id of the wrap object; absent = wrap around own frame exclusions. */
  aroundNodeId?: string | undefined;
  offset: number; // points
  invert: boolean;
}
/** Touch Type per-character transform (parity §10). */
export interface TouchTypeChar {
  index: number;
  dx: number;
  dy: number;
  scaleX: number; // percent
  scaleY: number;
  rotation: number; // degrees
}
/** Story panel options (parity §10). */
export interface StoryOptions {
  opticalAlignment: boolean;
  textDirection: 'ltr' | 'rtl';
  storyDirection: 'horizontal' | 'vertical';
}
export interface CharacterStyle {
  id: string;
  name: string;
  attrs: Partial<CharacterAttrs>;
}
export interface ParagraphStyle {
  id: string;
  name: string;
  attrs: Partial<ParagraphAttrs>;
  character?: Partial<CharacterAttrs> | undefined;
  nextStyleId?: string | undefined;
  basedOnId?: string | undefined;
}
/** Brush artwork snapshot: geometry + appearance in its own box. */
export interface BrushArtwork {
  subpaths: Subpath[];
  appearance: Appearance;
  width: number;
  height: number;
}
export type BrushKind = 'calligraphic' | 'scatter' | 'art' | 'pattern' | 'bristle';
export type BrushVariation = 'fixed' | 'random' | 'pressure' | 'tilt' | 'bearing' | 'rotation';
export type BrushColorization = 'none' | 'tints' | 'tints-shades' | 'hue-shift';
