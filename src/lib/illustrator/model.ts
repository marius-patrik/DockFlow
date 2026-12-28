/**
 * Illustrator scene model (docs/plans/illustrator-editor.md §2, slice 1).
 * Shared client/server: server owns geometry ops, client renders.
 * Coordinates are points, y-down, one shared canvas; artboards frame it.
 */
import { liveShapeSubpaths, normalizeLiveShape } from './shapes';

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
/**
 * Brush definition (parity §11). One record for every brush family;
 * fields a family does not use keep their defaults, so the options
 * dialog edits one shape and strokes reference the brush by id —
 * editing a brush re-renders every stroke that uses it.
 */
export interface BrushDef {
  id: string;
  name: string;
  kind: BrushKind;
  builtin?: boolean | undefined;
  library?: string | undefined;
  // Calligraphic + bristle nib.
  angle: number; // degrees
  roundness: number; // percent
  diameter: number; // points
  variation: BrushVariation;
  variationAmount: number; // percent
  // Scatter.
  size: number; // percent
  spacing: number; // percent of artwork width
  scatter: number; // percent of artwork height, perpendicular
  rotation: number; // degrees
  rotationRelative: 'path' | 'page';
  // Art.
  direction: 'left-to-right' | 'right-to-left' | 'top-to-bottom' | 'bottom-to-top';
  scaleMode: 'stretch' | 'proportional' | 'between-guides';
  overlap: 'none' | 'overlap' | 'adjust';
  // Pattern.
  fit: 'stretch' | 'add-space' | 'approximate';
  tileScale: number; // percent
  // Bristle.
  bristleShape: 'round' | 'flat' | 'fan';
  bristleLength: number; // percent
  density: number; // percent
  thickness: number; // percent
  paintOpacity: number; // percent
  stiffness: number; // percent
  colorization: BrushColorization;
  keyColor?: string | undefined;
  artwork?: BrushArtwork | undefined;
  cornerArtwork?: BrushArtwork | undefined;
  startArtwork?: BrushArtwork | undefined;
  endArtwork?: BrushArtwork | undefined;
}
/** Symbol definition (parity §12): artwork nodes in canvas coords. */
export interface SymbolDef {
  id: string;
  name: string;
  kind: 'static' | 'dynamic';
  exportType: 'graphic' | 'movie-clip';
  /** Registration point, 0..8 reading order over the 3×3 grid. */
  registration: number;
  nodes: VectorNode[];
  builtin?: boolean | undefined;
  library?: string | undefined;
  /** 9-slice scaling guides, offsets from each edge (points). */
  sliceGuides?: { left: number; right: number; top: number; bottom: number } | undefined;
}
/** Opacity mask on a group (parity §16); mask artwork is luminance. */
export interface OpacityMask {
  nodes: VectorNode[];
  clip: boolean;
  invert: boolean;
  linked: boolean;
}
export type CornerType = 'round' | 'inverted' | 'chamfer';
/** Live Shape parameters (parity §4); absent = plain primitive. */
export interface LiveShape {
  /** Per-corner radii TL/TR/BR/BL (rect; [0] rounds polygon/star vertices). */
  cornerRadii?: [number, number, number, number] | undefined;
  cornerTypes?: [CornerType, CornerType, CornerType, CornerType] | undefined;
  cornerRadiusLinked?: boolean | undefined;
  /** Ellipse pie wedge, degrees clockwise from 3 o'clock. */
  pieStart?: number | undefined;
  pieEnd?: number | undefined;
  /** Star inner radius as a fraction of the outer radius. */
  starInnerRatio?: number | undefined;
  /** Rotation about the centre, degrees; shape stays live. */
  rotation?: number | undefined;
}
/** One Live Paint face (parity §3): a planar region + its fill. */
export interface LivePaintFace {
  id: string;
  /** Closed rings (outer + holes), canvas points. */
  rings: Vec[][];
  /** Face fill; null = unpainted (transparent). */
  fill: Paint | null;
}
/** One Live Paint edge (parity §3): a path section + its stroke. */
export interface LivePaintEdge {
  id: string;
  points: Vec[];
  /** Edge stroke paint; null = unpainted. */
  stroke: Paint | null;
  weight: number;
}
export type LivePaintGapSize = 'small' | 'medium' | 'large' | 'custom';
/**
 * Live Paint group spec (parity §3): children are the source paths;
 * faces/edges are the planar subdivision derived from them (stored so
 * rendering needs no boolean engine; recomputed on make/paint ops).
 * Gaps up to `gap` points are bridged when faces are computed.
 */
export interface LivePaintSpec {
  gapSize: LivePaintGapSize;
  gap: number;
  faces: LivePaintFace[];
  edges: LivePaintEdge[];
}
/** Shaper group spec (parity §3): children are recognised shapes. */
export interface ShaperSpec {
  /** Scribble ribbon width used for combine/delete gestures. */
  scribbleWidth: number;
}
/** Compound shape operation (parity §6 Pathfinder Alt-click). */
export type CompoundShapeOp = 'unite' | 'minusFront' | 'minusBack' | 'intersect' | 'exclude';
/**
 * Compound shape spec (parity §6): children are the live operands;
 * `rings` is the server-computed boolean result (stored so rendering
 * needs no boolean engine; recomputed on create/change-op/expand).
 */
export interface CompoundShapeSpec {
  op: CompoundShapeOp;
  rings: Vec[][];
}
export type TextMode = 'point' | 'area' | 'path' | 'vertical';
export type TypeOnPathEffect = 'rainbow' | 'skew' | 'ribbon' | 'stair' | 'gravity';
export type VectorNode =
  | {
      kind: 'path';
      id: string;
      name: string;
      subpaths: Subpath[];
      /** Compound-path fill rule; absent = nonzero. */
      fillRule?: 'nonzero' | 'evenodd' | undefined;
      appearance: Appearance;
      visible: boolean;
      locked: boolean;
      /** Accessibility / web (parity §22/§24): alt text, decorative flag, hyperlink. */
      altText?: string | undefined;
      decorative?: boolean | undefined;
      hyperlink?: string | undefined;
      /** Owning layer (parity §13); absent = active/default layer. */
      layerId?: string | undefined;
    }
  | {
      kind: 'shape';
      id: string;
      name: string;
      shape: 'rect' | 'ellipse' | 'line' | 'polygon';
      x: number;
      y: number;
      width: number;
      height: number;
      live?: LiveShape | undefined;
      sides?: number | undefined;
      appearance: Appearance;
      visible: boolean;
      locked: boolean;
      /** Accessibility / web (parity §22/§24): alt text, decorative flag, hyperlink. */
      altText?: string | undefined;
      decorative?: boolean | undefined;
      hyperlink?: string | undefined;
      /** Owning layer (parity §13); absent = active/default layer. */
      layerId?: string | undefined;
    }
  | {
      kind: 'text';
      id: string;
      name: string;
      text: string;
      x: number;
      y: number;
      fontSize: number;
      /** Point (default), area (wrapped in width×height), path, or vertical. */
      mode?: TextMode | undefined;
      width?: number | undefined;
      height?: number | undefined;
      character?: Partial<CharacterAttrs> | undefined;
      paragraph?: Partial<ParagraphAttrs> | undefined;
      characterStyleId?: string | undefined;
      paragraphStyleId?: string | undefined;
      /** Type on a path: snapshot of the host path geometry (canvas coords). */
      pathSubpaths?: Subpath[] | undefined;
      pathEffect?: TypeOnPathEffect | undefined;
      pathFlip?: boolean | undefined;
      pathStartOffset?: number | undefined; // points along the path
      /** Threaded area text: next area node receiving overflow. */
      threadNextId?: string | undefined;
      /** Text that did not fit the area (threading source / overset marker). */
      overflowText?: string | undefined;
      /** Area type inside a closed path: host geometry snapshot (canvas coords). */
      areaPathSubpaths?: Subpath[] | undefined;
      typeArea?: TypeAreaOptions | undefined;
      wrap?: TextWrapOptions | undefined;
      touchType?: TouchTypeChar[] | undefined;
      story?: StoryOptions | undefined;
      /** Path-type spacing (points between glyphs) + bracket offsets. */
      pathSpacing?: number | undefined;
      pathStartBracket?: number | undefined;
      pathEndBracket?: number | undefined;
      /** Server-shaped glyph outlines (HarfBuzz), in em units scaled by fontSize. */
      glyphSubpaths?: Subpath[] | undefined;
      appearance: Appearance;
      visible: boolean;
      locked: boolean;
      /** Accessibility / web (parity §22/§24): alt text, decorative flag, hyperlink. */
      altText?: string | undefined;
      decorative?: boolean | undefined;
      hyperlink?: string | undefined;
      /** Owning layer (parity §13); absent = active/default layer. */
      layerId?: string | undefined;
    }
  | {
      kind: 'group';
      id: string;
      name: string;
      children: VectorNode[];
      /** Clipping group: the topmost child clips the rest (§16). */
      clip?: boolean | undefined;
      /** Keep the clipping path's own fill/stroke visible. */
      clipAppearanceRetained?: boolean | undefined;
      opacityMask?: OpacityMask | undefined;
      /** Symbol set: children are symbol instances (§12). */
      /** Envelope Distort container: children are the contents (§14). */
      envelope?: EnvelopeSpec | undefined;
      /** Blend container: children are the two source objects (§14). */
      blend?: BlendSpec | undefined;
      /** Repeat container: children are the live source artwork (§14). */
      /** Live Paint group: children are source paths (§3). */
      livePaint?: LivePaintSpec | undefined;
      /** Shaper group: children are recognised shapes (§3). */
      shaper?: ShaperSpec | undefined;
      /** Compound shape: children are live Pathfinder operands (§6). */
      compoundShape?: CompoundShapeSpec | undefined;
      repeat?: RepeatSpec | undefined;
      symbolSet?: boolean | undefined;
      appearance: Appearance;
      visible: boolean;
      locked: boolean;
      /** Accessibility / web (parity §22/§24): alt text, decorative flag, hyperlink. */
      altText?: string | undefined;
      decorative?: boolean | undefined;
      hyperlink?: string | undefined;
      /** Owning layer (parity §13); absent = active/default layer. */
      layerId?: string | undefined;
    }
  | {
      kind: 'symbol';
      id: string;
      name: string;
      symbolId: string;
      x: number;
      y: number;
      width: number;
      height: number;
      rotation?: number | undefined; // degrees about the centre
      /** Dynamic-symbol instance overrides; the link stays live. */
      overrides?:
        | {
            fillColor?: string | undefined;
            strokeColor?: string | undefined;
            opacity?: number | undefined;
          }
        | undefined;
      appearance: Appearance;
      visible: boolean;
      locked: boolean;
      /** Accessibility / web (parity §22/§24): alt text, decorative flag, hyperlink. */
      altText?: string | undefined;
      decorative?: boolean | undefined;
      hyperlink?: string | undefined;
      /** Owning layer (parity §13); absent = active/default layer. */
      layerId?: string | undefined;
    }
  | {
      kind: 'image';
      id: string;
      name: string;
      x: number;
      y: number;
      width: number;
      height: number;
      /** Embedded raster as a data URL; absent when only linked. */
      src?: string | undefined;
      /** Workspace-relative linked file path (Links panel, §15). */
      linkPath?: string | undefined;
      embedded: boolean;
      /** Source pixel dimensions + colour space from placement. */
      naturalWidth: number;
      naturalHeight: number;
      colorSpace: string;
      format: string;
      /** Non-destructive crop, fractions of the source (0..1 insets). */
      crop?: { top: number; right: number; bottom: number; left: number } | undefined;
      /** Link health at last check (§15). */
      linkStatus?: 'ok' | 'modified' | 'missing' | undefined;
      appearance: Appearance;
      visible: boolean;
      locked: boolean;
      /** Accessibility / web (parity §22/§24): alt text, decorative flag, hyperlink. */
      altText?: string | undefined;
      decorative?: boolean | undefined;
      hyperlink?: string | undefined;
      /** Owning layer (parity §13); absent = active/default layer. */
      layerId?: string | undefined;
    };
export type TextNode = Extract<VectorNode, { kind: 'text' }>;
export type SymbolNode = Extract<VectorNode, { kind: 'symbol' }>;
export interface Artboard {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  altText?: string | undefined;
  /** Preset the board was created from (§2). */
  preset?: string | undefined;
  showCenterMark?: boolean | undefined;
  showCrossHairs?: boolean | undefined;
  videoSafeAreas?: boolean | undefined;
  fadeOutside?: boolean | undefined;
  /** Per-artboard bleed/slug in points; absent = document bleed, no slug. */
  bleed?: number | undefined;
  slug?: number | undefined;
}
/** User-saved artboard preset (§2), stored in the document/profile layer. */
export interface ArtboardPreset {
  id: string;
  name: string;
  width: number;
  height: number;
}
/**
 * Layer (parity §13): top-level nodes carry `layerId`; sublayers nest via
 * `parentId`. Paint order stays node order; layer order is panel order
 * (first = topmost in the panel). Template layers dim + lock + never print.
 */
export interface LayerDef {
  id: string;
  name: string;
  parentId?: string | undefined;
  color: string;
  visible: boolean;
  locked: boolean;
  template: boolean;
  print: boolean;
  /** Template dimming, percent 0..100. */
  dimImages: number;
  preview: boolean;
  outline: boolean;
  /** Layer appearance: opacity/blend applied to contained artwork. */
  appearance?: Appearance | undefined;
}
/** Saved visibility state (§13 layer-comp equivalent). */
export interface LayerComp {
  id: string;
  name: string;
  visibility: Record<string, boolean>;
  nodeVisibility: Record<string, boolean>;
}
/** Web slice (parity §22): export region with link options. */
export interface SliceDef {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  type: 'image' | 'no-image' | 'html-text';
  url?: string | undefined;
  target?: string | undefined;
  altText?: string | undefined;
  background?: string | undefined;
}
/** One export format row (Export for Screens / Asset Export, §22). */
export interface ExportFormatRow {
  format: 'png' | 'jpeg' | 'svg' | 'pdf' | 'webp' | 'avif' | 'gif';
  scaleMode: 'scale' | 'width' | 'height' | 'fit';
  scale: number;
  width?: number | undefined;
  height?: number | undefined;
  suffix: string;
  quality?: number | undefined;
}
/** Collected export asset (Asset Export panel, §22). */
export interface ExportAsset {
  id: string;
  name: string;
  nodeIds: string[];
  rows: ExportFormatRow[];
}
/** Recorded export run (asset history + re-export, §22). */
export interface ExportHistoryEntry {
  id: string;
  at: string;
  kind: 'screens' | 'assets' | 'slices' | 'icons' | 'save-for-web' | 'batch';
  filenames: string[];
  totalBytes: number;
  /** Serialised plan so the run can be re-exported as-is. */
  plan: string;
}
export interface DocumentMetadata {
  title: string;
  author: string;
  description: string;
  keywords: string[];
  copyrightStatus: 'unknown' | 'copyrighted' | 'public-domain';
  copyrightNotice: string;
  copyrightUrl: string;
}
/** Variable definition (parity §19): bound to one object. */
export interface VariableDef {
  id: string;
  name: string;
  kind: 'visibility' | 'text' | 'linked-file' | 'graph-data';
  nodeId?: string | undefined;
}
export interface DataSet {
  id: string;
  name: string;
  values: Record<string, string | boolean>;
}
/** One recorded action step (parity §20). */
export interface ActionStep {
  type: 'op' | 'menu' | 'stop' | 'path' | 'conditional';
  /** Operation name for op/menu steps (see automation engine). */
  op?: string | undefined;
  params?: Record<string, string | number | boolean> | undefined;
  message?: string | undefined;
  /** Conditional: run `op` only when the test holds. */
  condition?: 'has-selection' | 'no-selection' | 'has-text' | 'document-nonempty' | undefined;
  modal?: boolean | undefined;
}
export interface ActionDef {
  id: string;
  name: string;
  set: string;
  steps: ActionStep[];
  shortcut?: string | undefined;
}
export type GraphType =
  | 'column'
  | 'stacked-column'
  | 'bar'
  | 'stacked-bar'
  | 'line'
  | 'area'
  | 'scatter'
  | 'pie'
  | 'radar';
/** Live graph object spec (parity §20); artwork is a generated group. */
export interface GraphSpec {
  id: string;
  nodeId: string;
  type: GraphType;
  /** Rows are categories, columns are series. */
  data: number[][];
  categories: string[];
  seriesNames: string[];
  legend: 'none' | 'right' | 'bottom';
  valueAxisTitle: string;
  categoryAxisTitle: string;
  design: 'flat' | 'sliding' | 'repeating';
}
/** Live dimension object spec (parity §18); artwork is a generated group. */
export interface DimensionSpec {
  id: string;
  nodeId: string;
  kind: 'linear' | 'angular' | 'radius';
  p1: Vec;
  p2: Vec;
  center?: Vec | undefined;
  offset: number;
  precision: number;
  units: 'pt' | 'mm' | 'cm' | 'in' | 'px';
  textOverride?: string | undefined;
}
/** Perspective grid state (parity §18). */
export interface PerspectiveGrid {
  visible: boolean;
  type: 'one-point' | 'two-point' | 'three-point';
  horizonY: number;
  vanishingLeft: Vec;
  vanishingRight: Vec;
  vanishingVertical: Vec;
  spacing: number;
  scale: number;
  viewingAngle: number;
  viewingDistance: number;
  color: string;
  opacity: number;
  activePlane: 'left' | 'right' | 'horizontal';
  locked: boolean;
  lockStationPoint: boolean;
  presetName?: string | undefined;
}
/** Named saved selection (parity §5): node ids, resolved live on apply. */
export interface SavedSelection {
  id: string;
  name: string;
  nodeIds: string[];
}
export interface GuideDef {
  id: string;
  orientation: 'horizontal' | 'vertical';
  position: number;
  /** Path-shaped guide (Make Guides, §6): polyline points; when set,
   * orientation/position describe its bounds origin only. */
  points?: Vec[] | undefined;
  closed?: boolean | undefined;
}
export interface VectorDocument {
  // Index signature: documents cross the bounded-JSON tRPC boundary
  // as Record<string, unknown> (server normalises the tree).
  [key: string]: unknown;
  version: 2;
  name: string;
  /** Document colour mode (Document Setup / print, §1/§21). */
  colorMode: 'rgb' | 'cmyk';
  /** Bleed per side in points (Document Setup, §1/§21). */
  bleed: { top: number; right: number; bottom: number; left: number };
  /** Document Info / XMP metadata (§1/§26). */
  metadata: DocumentMetadata;
  artboards: Artboard[];
  activeArtboardId: string;
  artboardPresets: ArtboardPreset[];
  layers: LayerDef[];
  activeLayerId: string;
  layerComps: LayerComp[];
  pasteRemembersLayers: boolean;
  nodes: VectorNode[];
  swatches: Swatch[];
  /** Colour groups (§8); absent in older documents. */
  colorGroups?: ColorGroup[] | undefined;
  /** Swatch library names pinned open (§8 persistent libraries). */
  persistentSwatchLibraries?: string[] | undefined;
  graphicStyles: GraphicStyle[];
  /** Default appearance for new art (§7 preference); absent = stock. */
  defaultAppearance?: Appearance | undefined;
  characterStyles: CharacterStyle[];
  paragraphStyles: ParagraphStyle[];
  brushes: BrushDef[];
  symbols: SymbolDef[];
  /** Saved width profiles (§11): name → width points. */
  widthProfiles: { id: string; name: string; points: WidthPoint[] }[];
  /** Document raster-effects resolution, ppi (Document Setup, §17). */
  rasterEffectsResolution: number;
  /** Transparency grid (Document Setup, §16). */
  transparencyGrid: { show: boolean; size: number; light: string; dark: string };
  recentColors: string[];
  /** Variables + data sets (§19), actions (§20), live graphs/dimensions. */
  variables: VariableDef[];
  dataSets: DataSet[];
  actions: ActionDef[];
  graphs: GraphSpec[];
  dimensions: DimensionSpec[];
  perspective: PerspectiveGrid;
  /** Saved perspective grid presets (§18); absent in older documents. */
  perspectivePresets?: { id: string; name: string; grid: PerspectiveGrid }[] | undefined;
  guides: GuideDef[];
  /** Named saved selections (parity §5). */
  savedSelections: SavedSelection[];
  /** Web slices, collected assets, export history (parity §22). */
  slices: SliceDef[];
  assets: ExportAsset[];
  exportHistory: ExportHistoryEntry[];
  viewPrefs: {
    rulers: boolean;
    rulerUnit: 'pt' | 'mm' | 'cm' | 'in' | 'px';
    rulerOrigin: Vec;
    grid: boolean;
    gridSpacing: number;
    gridSubdivisions: number;
    snapToGrid: boolean;
    snapToPixel: boolean;
    guidesLocked: boolean;
    guideColor: string;
    trimView: boolean;
    outlinePreview: boolean;
    showArtboardNames: boolean;
    globalRulers: boolean;
    viewRotation: number;
    /** Selection tolerance in screen px for hit testing (parity §5). */
    selectionTolerance: number;
    /** Object selection by path only: fill clicks do not select (§5). */
    objectSelectionByPathOnly: boolean;
    /** Highlight anchor points on mouse-over (§5). */
    highlightAnchorsOnHover: boolean;
    /** Scale strokes & effects with bounding-box transforms (§5). */
    scaleStrokesAndEffects: boolean;
    /** Bounds include stroke weight (preview) vs geometry only (§4). */
    usePreviewBounds: boolean;
    /** Grid line colour + draw order vs artwork (§18). */
    gridColor: string;
    gridInFront: boolean;
    /** Guide rendering style (§18). */
    guideStyle: 'solid' | 'dashed';
    /** Pixel preview + align new objects to the pixel grid (§18). */
    pixelPreview: boolean;
    alignNewObjectsToPixelGrid: boolean;
    /** Presentation mode hides panel chrome around the canvas (§18). */
    presentationMode: boolean;
    /** Preview renderer: GPU, CPU fallback, or outline (§18). */
    previewMode: 'gpu' | 'cpu' | 'outline';
    animatedZoom: boolean;
    scrubbyZoom: boolean;
  };
}
let counter = 0;
export function newId(prefix = 'node'): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}
export const defaultStrokeStyle = (weight = 1.5): StrokeStyle => ({
  weight,
  cap: 'butt',
  join: 'miter',
  miterLimit: 4,
  dash: [],
  dashOffset: 0,
  align: 'center',
  arrowStart: 'none',
  arrowEnd: 'none',
  arrowScale: 1,
});
export const fillItem = (paint: Paint): AppearanceItem => ({
  id: newId('fill'),
  kind: 'fill',
  paint,
  opacity: 1,
  blendMode: 'normal',
  visible: true,
});
export const strokeItem = (paint: Paint, weight = 1.5): AppearanceItem => ({
  id: newId('stroke'),
  kind: 'stroke',
  paint,
  opacity: 1,
  blendMode: 'normal',
  visible: true,
  stroke: defaultStrokeStyle(weight),
});
export const solidPaint = (color: string): Extract<Paint, { type: 'solid' }> => ({
  type: 'solid',
  color,
});
export const defaultAppearance = (): Appearance => ({
  items: [strokeItem(solidPaint('#1c1c1e')), fillItem(solidPaint('#4f8ff7'))],
  opacity: 1,
});
export const DEFAULT_SWATCHES: Swatch[] = [
  ['Black', '#1c1c1e'],
  ['White', '#ffffff'],
  ['Red', '#e03131'],
  ['Orange', '#f08c00'],
  ['Yellow', '#ffd43b'],
  ['Green', '#2f9e44'],
  ['Blue', '#1971c2'],
  ['Violet', '#7048e8'],
  ['Pink', '#e64980'],
  ['Grey', '#868e96'],
].map(([name, color]) => ({
  id: `swatch-${name.toLowerCase()}`,
  name,
  color,
  kind: 'process' as const,
  global: false,
}));
export function defaultBrush(kind: BrushKind, name = 'New brush'): BrushDef {
  return {
    id: newId('brush'),
    name,
    kind,
    angle: 45,
    roundness: 25,
    diameter: 12,
    variation: 'fixed',
    variationAmount: 50,
    size: 100,
    spacing: 120,
    scatter: 0,
    rotation: 0,
    rotationRelative: 'path',
    direction: 'left-to-right',
    scaleMode: 'stretch',
    overlap: 'none',
    fit: 'stretch',
    tileScale: 100,
    bristleShape: 'round',
    bristleLength: 100,
    density: 60,
    thickness: 50,
    paintOpacity: 80,
    stiffness: 50,
    colorization: 'tints',
  };
}
const artworkOf = (subpaths: Subpath[], color: string): BrushArtwork => {
  const pts = subpaths.flatMap((sp) => sp.anchors.map((a) => a.point));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return {
    subpaths,
    appearance: { items: [fillItem(solidPaint(color))], opacity: 1 },
    width: Math.max(...xs) - Math.min(...xs) || 1,
    height: Math.max(...ys) - Math.min(...ys) || 1,
  };
};
const starSubpaths = (cx: number, cy: number, r: number): Subpath[] => [
  {
    closed: true,
    anchors: Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 2 === 0 ? r : r * 0.45;
      return { point: { x: cx + rad * Math.cos(a), y: cy + rad * Math.sin(a) } };
    }),
  },
];
const circleSubpaths = (cx: number, cy: number, r: number): Subpath[] =>
  shapeToSubpaths({
    kind: 'shape',
    id: 'tmp',
    name: 'circle',
    shape: 'ellipse',
    x: cx - r,
    y: cy - r,
    width: r * 2,
    height: r * 2,
    appearance: defaultAppearance(),
    visible: true,
    locked: false,
  });
/** Built-in brush libraries (§11): artistic, borders, decorative. */
export function builtinBrushes(): BrushDef[] {
  const mk = (kind: BrushKind, name: string, library: string, patch: Partial<BrushDef>) => ({
    ...defaultBrush(kind, name),
    id: `brush-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    builtin: true,
    library,
    ...patch,
  });
  return [
    mk('calligraphic', 'Calligraphic 6pt', 'Artistic', { diameter: 6, angle: 45, roundness: 20 }),
    mk('calligraphic', 'Calligraphic 18pt', 'Artistic', { diameter: 18, angle: 30, roundness: 35 }),
    mk('bristle', 'Bristle Round', 'Artistic', { diameter: 24, density: 70 }),
    mk('bristle', 'Bristle Fan', 'Artistic', {
      diameter: 32,
      bristleShape: 'fan',
      density: 45,
      paintOpacity: 65,
    }),
    mk('scatter', 'Scatter Stars', 'Decorative', {
      artwork: artworkOf(starSubpaths(10, 10, 10), '#f08c00'),
      spacing: 160,
      scatter: 60,
      variation: 'random',
    }),
    mk('scatter', 'Scatter Dots', 'Decorative', {
      artwork: artworkOf(circleSubpaths(6, 6, 6), '#1971c2'),
      spacing: 140,
    }),
    mk('art', 'Art Arrow', 'Decorative', {
      artwork: artworkOf(
        [
          {
            closed: true,
            anchors: [
              { point: { x: 0, y: 8 } },
              { point: { x: 44, y: 8 } },
              { point: { x: 44, y: 2 } },
              { point: { x: 60, y: 12 } },
              { point: { x: 44, y: 22 } },
              { point: { x: 44, y: 16 } },
              { point: { x: 0, y: 16 } },
            ],
          },
        ],
        '#2f9e44',
      ),
    }),
    mk('pattern', 'Pattern Diamonds', 'Borders', {
      artwork: artworkOf(
        [
          {
            closed: true,
            anchors: [
              { point: { x: 10, y: 0 } },
              { point: { x: 20, y: 10 } },
              { point: { x: 10, y: 20 } },
              { point: { x: 0, y: 10 } },
            ],
          },
        ],
        '#7048e8',
      ),
      cornerArtwork: artworkOf(circleSubpaths(10, 10, 7), '#7048e8'),
      startArtwork: artworkOf(circleSubpaths(6, 10, 6), '#e64980'),
      endArtwork: artworkOf(circleSubpaths(6, 10, 6), '#e64980'),
    }),
    mk('pattern', 'Pattern Dots Border', 'Borders', {
      artwork: artworkOf(circleSubpaths(8, 8, 8), '#1c1c1e'),
      fit: 'add-space',
    }),
  ];
}
/** Built-in symbol libraries (§12). */
export function builtinSymbols(): SymbolDef[] {
  const node = (name: string, subpaths: Subpath[], color: string): VectorNode => ({
    kind: 'path',
    id: newId('symbol-node'),
    name,
    subpaths,
    appearance: { items: [fillItem(solidPaint(color))], opacity: 1 },
    visible: true,
    locked: false,
  });
  return [
    {
      id: 'symbol-star',
      name: 'Star',
      kind: 'dynamic',
      exportType: 'graphic',
      registration: 4,
      builtin: true,
      library: 'Decorative',
      nodes: [node('Star', starSubpaths(50, 50, 48), '#f08c00')],
    },
    {
      id: 'symbol-badge',
      name: 'Badge',
      kind: 'static',
      exportType: 'graphic',
      registration: 4,
      builtin: true,
      library: 'Decorative',
      nodes: [
        node('Badge ring', circleSubpaths(50, 50, 48), '#1971c2'),
        node('Badge centre', circleSubpaths(50, 50, 30), '#ffffff'),
        node('Badge star', starSubpaths(50, 50, 24), '#1971c2'),
      ],
    },
    {
      id: 'symbol-arrow',
      name: 'Arrow',
      kind: 'dynamic',
      exportType: 'graphic',
      registration: 3,
      builtin: true,
      library: 'Arrows',
      sliceGuides: { left: 12, right: 28, top: 10, bottom: 10 },
      nodes: [
        node(
          'Arrow',
          [
            {
              closed: true,
              anchors: [
                { point: { x: 0, y: 35 } },
                { point: { x: 62, y: 35 } },
                { point: { x: 62, y: 15 } },
                { point: { x: 100, y: 50 } },
                { point: { x: 62, y: 85 } },
                { point: { x: 62, y: 65 } },
                { point: { x: 0, y: 65 } },
              ],
            },
          ],
          '#2f9e44',
        ),
      ],
    },
  ];
}
export function defaultLayer(id = 'layer-1', name = 'Layer 1'): LayerDef {
  return {
    id,
    name,
    color: '#4f8ff7',
    visible: true,
    locked: false,
    template: false,
    print: true,
    dimImages: 50,
    preview: true,
    outline: false,
  };
}
export function createDocument(name = 'Untitled artwork'): VectorDocument {
  return {
    version: 2,
    name,
    colorMode: 'rgb',
    bleed: { top: 0, right: 0, bottom: 0, left: 0 },
    metadata: {
      title: name,
      author: '',
      description: '',
      keywords: [],
      copyrightStatus: 'unknown',
      copyrightNotice: '',
      copyrightUrl: '',
    },
    artboards: [{ id: 'artboard-1', name: 'Artboard 1', x: 0, y: 0, width: 800, height: 600 }],
    activeArtboardId: 'artboard-1',
    artboardPresets: [],
    layers: [defaultLayer()],
    activeLayerId: 'layer-1',
    layerComps: [],
    pasteRemembersLayers: false,
    nodes: [],
    swatches: structuredClone(DEFAULT_SWATCHES),
    graphicStyles: [],
    characterStyles: [],
    paragraphStyles: [],
    brushes: builtinBrushes(),
    symbols: builtinSymbols(),
    widthProfiles: [],
    rasterEffectsResolution: 300,
    transparencyGrid: { show: false, size: 16, light: '#ffffff', dark: '#cccccc' },
    recentColors: [],
    variables: [],
    dataSets: [],
    actions: [],
    graphs: [],
    dimensions: [],
    perspective: {
      visible: false,
      type: 'two-point',
      horizonY: 300,
      vanishingLeft: { x: -400, y: 300 },
      vanishingRight: { x: 1200, y: 300 },
      vanishingVertical: { x: 400, y: -900 },
      spacing: 50,
      scale: 1,
      viewingAngle: 45,
      viewingDistance: 1000,
      color: '#1971c2',
      opacity: 0.5,
      activePlane: 'left',
      locked: false,
      lockStationPoint: false,
    },
    guides: [],
    savedSelections: [],
    slices: [],
    assets: [],
    exportHistory: [],
    viewPrefs: {
      rulers: false,
      rulerUnit: 'pt',
      rulerOrigin: { x: 0, y: 0 },
      grid: false,
      gridSpacing: 36,
      gridSubdivisions: 4,
      snapToGrid: false,
      snapToPixel: false,
      guidesLocked: false,
      guideColor: '#4dabf7',
      trimView: false,
      outlinePreview: false,
      showArtboardNames: true,
      globalRulers: true,
      viewRotation: 0,
      selectionTolerance: 3,
      objectSelectionByPathOnly: false,
      highlightAnchorsOnHover: true,
      scaleStrokesAndEffects: false,
      usePreviewBounds: false,
      gridColor: '#adb5bd',
      gridInFront: false,
      guideStyle: 'solid',
      pixelPreview: false,
      alignNewObjectsToPixelGrid: false,
      presentationMode: false,
      previewMode: 'gpu',
      animatedZoom: true,
      scrubbyZoom: true,
    },
  };
}
/** Migrate a slice-1 (version 1) document or partial input to version 2. */
export function normalizeDocument(input: unknown): VectorDocument {
  const raw = (input ?? {}) as Record<string, unknown>;
  const doc = createDocument(typeof raw.name === 'string' ? raw.name : 'Untitled artwork');
  if (Array.isArray(raw.artboards) && raw.artboards.length > 0) {
    doc.artboards = (raw.artboards as Artboard[]).map((board, index) => ({
      ...board,
      id: board.id ?? `artboard-${index + 1}`,
      name: board.name ?? `Artboard ${index + 1}`,
      width: Math.max(1, board.width || 800),
      height: Math.max(1, board.height || 600),
    }));
  }
  doc.activeArtboardId =
    typeof raw.activeArtboardId === 'string' &&
    doc.artboards.some((b) => b.id === raw.activeArtboardId)
      ? raw.activeArtboardId
      : doc.artboards[0].id;
  if (Array.isArray(raw.artboardPresets))
    doc.artboardPresets = raw.artboardPresets as ArtboardPreset[];
  if (Array.isArray(raw.layers) && raw.layers.length > 0)
    doc.layers = (raw.layers as LayerDef[]).map((layer, index) => ({
      ...defaultLayer(layer.id ?? `layer-${index + 1}`, layer.name ?? `Layer ${index + 1}`),
      ...layer,
    }));
  doc.activeLayerId =
    typeof raw.activeLayerId === 'string' && doc.layers.some((l) => l.id === raw.activeLayerId)
      ? raw.activeLayerId
      : doc.layers[0].id;
  if (Array.isArray(raw.layerComps)) doc.layerComps = raw.layerComps as LayerComp[];
  doc.pasteRemembersLayers = raw.pasteRemembersLayers === true;
  if (Array.isArray(raw.swatches)) {
    const modes = ['cmyk', 'rgb', 'hsb', 'web', 'lab', 'grayscale'];
    const seenIds = new Set<string>();
    doc.swatches = (raw.swatches as Swatch[])
      .filter((s) => s && typeof s.name === 'string' && typeof s.color === 'string')
      .map((s, index) => {
        let id = typeof s.id === 'string' && s.id ? s.id : `swatch-${index + 1}`;
        while (seenIds.has(id)) id = `${id}-2`;
        seenIds.add(id);
        const numbers = (v: unknown): number[] | undefined =>
          Array.isArray(v) && v.every((n) => typeof n === 'number' && Number.isFinite(n))
            ? (v as number[]).slice(0, 4)
            : undefined;
        return {
          ...s,
          id,
          kind: ['process', 'spot', 'gradient', 'pattern'].includes(s.kind) ? s.kind : 'process',
          global: s.global === true,
          colorMode: modes.includes(s.colorMode ?? '') ? s.colorMode : undefined,
          values: numbers(s.values),
          alternate:
            s.alternate &&
            (s.alternate.mode === 'lab' || s.alternate.mode === 'cmyk') &&
            numbers(s.alternate.values)
              ? { mode: s.alternate.mode, values: numbers(s.alternate.values) as number[] }
              : undefined,
          tint:
            typeof s.tint === 'number' && Number.isFinite(s.tint)
              ? Math.min(100, Math.max(0, s.tint))
              : undefined,
        } as Swatch;
      });
    const ids = new Set(doc.swatches.map((s) => s.id));
    for (const s of doc.swatches) if (s.tintOf && !ids.has(s.tintOf)) s.tintOf = undefined;
  }
  if (Array.isArray(raw.colorGroups)) {
    const ids = new Set(doc.swatches.map((s) => s.id));
    doc.colorGroups = (raw.colorGroups as ColorGroup[])
      .filter((g) => g && typeof g.name === 'string')
      .map((g, index) => ({
        id: typeof g.id === 'string' && g.id ? g.id : `color-group-${index + 1}`,
        name: g.name,
        swatchIds: Array.isArray(g.swatchIds)
          ? g.swatchIds.filter((id) => typeof id === 'string' && ids.has(id))
          : [],
        harmony: typeof g.harmony === 'string' ? g.harmony : undefined,
      }));
  }
  if (Array.isArray(raw.persistentSwatchLibraries))
    doc.persistentSwatchLibraries = raw.persistentSwatchLibraries.filter(
      (n): n is string => typeof n === 'string',
    );
  if (Array.isArray(raw.graphicStyles))
    doc.graphicStyles = (raw.graphicStyles as GraphicStyle[]).map((style) => ({
      ...style,
      appearance: normalizeAppearance(style.appearance),
    }));
  if (raw.defaultAppearance && typeof raw.defaultAppearance === 'object')
    doc.defaultAppearance = normalizeAppearance(raw.defaultAppearance);
  if (Array.isArray(raw.characterStyles))
    doc.characterStyles = raw.characterStyles as CharacterStyle[];
  if (Array.isArray(raw.paragraphStyles))
    doc.paragraphStyles = raw.paragraphStyles as ParagraphStyle[];
  if (Array.isArray(raw.recentColors)) doc.recentColors = raw.recentColors as string[];
  // Slice-5 collections: absent (older document) keeps the built-in
  // libraries; a present array is respected exactly, deletions included.
  if (Array.isArray(raw.brushes))
    doc.brushes = (raw.brushes as BrushDef[]).map((b) => ({
      ...defaultBrush(b.kind, b.name),
      ...b,
    }));
  if (Array.isArray(raw.symbols)) doc.symbols = raw.symbols as SymbolDef[];
  if (Array.isArray(raw.widthProfiles))
    doc.widthProfiles = raw.widthProfiles as VectorDocument['widthProfiles'];
  if (raw.colorMode === 'cmyk' || raw.colorMode === 'rgb') doc.colorMode = raw.colorMode;
  if (raw.bleed && typeof raw.bleed === 'object') {
    const bleed = raw.bleed as Record<string, unknown>;
    for (const side of ['top', 'right', 'bottom', 'left'] as const) {
      const value = bleed[side];
      if (typeof value === 'number' && Number.isFinite(value))
        doc.bleed[side] = Math.min(2000, Math.max(0, value));
    }
  }
  if (raw.metadata && typeof raw.metadata === 'object') {
    const meta = raw.metadata as Record<string, unknown>;
    for (const key of [
      'title',
      'author',
      'description',
      'copyrightNotice',
      'copyrightUrl',
    ] as const) {
      if (typeof meta[key] === 'string') doc.metadata[key] = meta[key] as string;
    }
    if (Array.isArray(meta.keywords))
      doc.metadata.keywords = meta.keywords.filter((k): k is string => typeof k === 'string');
    if (
      meta.copyrightStatus === 'copyrighted' ||
      meta.copyrightStatus === 'public-domain' ||
      meta.copyrightStatus === 'unknown'
    )
      doc.metadata.copyrightStatus = meta.copyrightStatus;
  }
  if (typeof raw.rasterEffectsResolution === 'number')
    doc.rasterEffectsResolution = raw.rasterEffectsResolution;
  if (raw.transparencyGrid && typeof raw.transparencyGrid === 'object')
    doc.transparencyGrid = { ...doc.transparencyGrid, ...(raw.transparencyGrid as object) };
  for (const key of [
    'variables',
    'dataSets',
    'actions',
    'graphs',
    'dimensions',
    'guides',
    'savedSelections',
    'slices',
    'assets',
    'exportHistory',
  ] as const) {
    if (Array.isArray(raw[key])) doc[key] = raw[key] as never;
  }
  if (raw.perspective && typeof raw.perspective === 'object')
    doc.perspective = { ...doc.perspective, ...(raw.perspective as object) };
  if (raw.viewPrefs && typeof raw.viewPrefs === 'object')
    doc.viewPrefs = { ...doc.viewPrefs, ...(raw.viewPrefs as object) };
  const nodes = Array.isArray(raw.nodes) ? (raw.nodes as VectorNode[]) : [];
  doc.nodes = nodes.map((node) => {
    const normalized = normalizeNode(node);
    return normalized.layerId && doc.layers.some((l) => l.id === normalized.layerId)
      ? normalized
      : { ...normalized, layerId: doc.activeLayerId };
  });
  doc.symbols = doc.symbols.map((s) => ({ ...s, nodes: (s.nodes ?? []).map(normalizeNode) }));
  return doc;
}
/** Junk-repair a stored compound-shape spec; undefined when absent. */
export function normalizeCompoundShape(input: unknown): CompoundShapeSpec | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const raw = input as Record<string, unknown>;
  const ops: CompoundShapeOp[] = ['unite', 'minusFront', 'minusBack', 'intersect', 'exclude'];
  const op = ops.includes(raw.op as CompoundShapeOp) ? (raw.op as CompoundShapeOp) : 'unite';
  const rings: Vec[][] = (Array.isArray(raw.rings) ? raw.rings : [])
    .slice(0, 4096)
    .flatMap((ring) => {
      const points = (Array.isArray(ring) ? ring : []).slice(0, 20000).flatMap((p) => {
        const v = p as { x?: unknown; y?: unknown } | null;
        return v && Number.isFinite(v.x) && Number.isFinite(v.y)
          ? [{ x: v.x as number, y: v.y as number }]
          : [];
      });
      return points.length >= 3 ? [points] : [];
    });
  return { op, rings };
}
/** Junk-repair a stored Live Paint spec; undefined when absent/invalid. */
export function normalizeLivePaint(input: unknown): LivePaintSpec | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const raw = input as Record<string, unknown>;
  const gapSize: LivePaintGapSize =
    raw.gapSize === 'small' || raw.gapSize === 'medium' || raw.gapSize === 'large'
      ? raw.gapSize
      : 'custom';
  const gap = Math.min(500, Math.max(0, Number(raw.gap) || 0));
  const vec = (v: unknown): Vec | null => {
    const p = v as { x?: unknown | undefined; y?: unknown } | null;
    return p && Number.isFinite(p.x) && Number.isFinite(p.y)
      ? { x: p.x as number, y: p.y as number }
      : null;
  };
  const faces: LivePaintFace[] = (Array.isArray(raw.faces) ? raw.faces : [])
    .slice(0, 4096)
    .flatMap((f, i) => {
      const face = f as Record<string, unknown>;
      const rings = (Array.isArray(face.rings) ? face.rings : [])
        .map((ring) =>
          (Array.isArray(ring) ? ring : []).flatMap((p) => {
            const v = vec(p);
            return v ? [v] : [];
          }),
        )
        .filter((ring) => ring.length >= 3);
      if (!rings.length) return [];
      return [
        {
          id: typeof face.id === 'string' ? face.id : `face-${i + 1}`,
          rings,
          fill: (face.fill as Paint | null) ?? null,
        },
      ];
    });
  const edges: LivePaintEdge[] = (Array.isArray(raw.edges) ? raw.edges : [])
    .slice(0, 8192)
    .flatMap((e, i) => {
      const edge = e as Record<string, unknown>;
      const points = (Array.isArray(edge.points) ? edge.points : []).flatMap((p) => {
        const v = vec(p);
        return v ? [v] : [];
      });
      if (points.length < 2) return [];
      return [
        {
          id: typeof edge.id === 'string' ? edge.id : `edge-${i + 1}`,
          points,
          stroke: (edge.stroke as Paint | null) ?? null,
          weight: Math.min(500, Math.max(0.1, Number(edge.weight) || 1.5)),
        },
      ];
    });
  return { gapSize, gap, faces, edges };
}
function normalizeNode(node: VectorNode): VectorNode {
  const base = { ...node, appearance: normalizeAppearance(node.appearance) };
  if (base.kind === 'group') {
    return {
      ...base,
      livePaint: normalizeLivePaint(base.livePaint),
      shaper: base.shaper
        ? {
            scribbleWidth: Math.min(200, Math.max(1, Number(base.shaper.scribbleWidth) || 24)),
          }
        : undefined,
      compoundShape: normalizeCompoundShape(base.compoundShape),
      children: (base.children ?? []).map(normalizeNode),
      opacityMask: base.opacityMask
        ? { ...base.opacityMask, nodes: (base.opacityMask.nodes ?? []).map(normalizeNode) }
        : undefined,
    };
  }
  if (base.kind === 'shape') return { ...base, live: normalizeLiveShape(base.live) };
  return base;
}

const clamp01 = (n: unknown, fallback: number): number =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;
const finiteOr = (n: unknown, fallback: number): number =>
  typeof n === 'number' && Number.isFinite(n) ? n : fallback;
/** Junk-tolerant paint normalisation (gradient depth fields, §8). */
export function normalizePaint(input: unknown): Paint {
  const raw = (input ?? {}) as Record<string, unknown>;
  if (raw.type === 'none') return { type: 'none' };
  if (raw.type === 'pattern') {
    const motifs = ['stripes', 'dots', 'checker', 'crosshatch', 'grid'];
    const tileTypes = ['grid', 'brick-row', 'brick-column', 'hex-column', 'hex-row'];
    const ed = (raw.editing ?? null) as Record<string, unknown> | null;
    return {
      type: 'pattern',
      motif: (motifs.includes(raw.motif as string) ? raw.motif : 'dots') as PatternMotif,
      foreground: typeof raw.foreground === 'string' ? raw.foreground : '#000000',
      background: typeof raw.background === 'string' ? raw.background : null,
      scale: Math.min(2000, Math.max(2, finiteOr(raw.scale, 24))),
      rotation: finiteOr(raw.rotation, 0),
      offsetX: finiteOr(raw.offsetX, 0),
      offsetY: finiteOr(raw.offsetY, 0),
      tileType: tileTypes.includes(raw.tileType as string)
        ? (raw.tileType as PatternTileType)
        : undefined,
      tileWidth:
        typeof raw.tileWidth === 'number' ? Math.min(2000, Math.max(2, raw.tileWidth)) : undefined,
      tileHeight:
        typeof raw.tileHeight === 'number'
          ? Math.min(2000, Math.max(2, raw.tileHeight))
          : undefined,
      overlapFront: typeof raw.overlapFront === 'boolean' ? raw.overlapFront : undefined,
      swatchId: typeof raw.swatchId === 'string' ? raw.swatchId : undefined,
      artwork: Array.isArray(raw.artwork) ? (raw.artwork as VectorNode[]).slice(0, 256) : undefined,
      scaleX: typeof raw.scaleX === 'number' ? Math.min(20, Math.max(0.05, raw.scaleX)) : undefined,
      scaleY: typeof raw.scaleY === 'number' ? Math.min(20, Math.max(0.05, raw.scaleY)) : undefined,
      editing: ed
        ? {
            dimCopies: ed.dimCopies !== false,
            showTileEdge: ed.showTileEdge !== false,
            copies: Math.min(9, Math.max(1, Math.round(finiteOr(ed.copies, 5)))),
            fade: clamp01(ed.fade, 0.5),
          }
        : undefined,
    };
  }
  if (raw.type !== 'gradient') {
    return {
      type: 'solid',
      color: typeof raw.color === 'string' ? raw.color : '#000000',
      swatchId: typeof raw.swatchId === 'string' ? raw.swatchId : undefined,
      tint: typeof raw.tint === 'number' ? Math.min(100, Math.max(0, raw.tint)) : undefined,
    };
  }
  const point = (p: unknown, index: number): FreeformPoint | null => {
    const r = (p ?? {}) as Record<string, unknown>;
    if (typeof r.color !== 'string') return null;
    return {
      id: typeof r.id === 'string' && r.id ? r.id : `ff-${index + 1}`,
      x: clamp01(r.x, 0.5),
      y: clamp01(r.y, 0.5),
      color: r.color,
      opacity: clamp01(r.opacity, 1),
      swatchId: typeof r.swatchId === 'string' ? r.swatchId : undefined,
    };
  };
  const stopsRaw = Array.isArray(raw.stops) ? raw.stops : [];
  const stops: GradientStop[] = stopsRaw
    .map((stop, index) => {
      const r = (stop ?? {}) as Record<string, unknown>;
      if (typeof r.color !== 'string') return null;
      return {
        offset: clamp01(r.offset, index === 0 ? 0 : 1),
        color: r.color,
        opacity: clamp01(r.opacity, 1),
        swatchId: typeof r.swatchId === 'string' ? r.swatchId : undefined,
        midpoint:
          typeof r.midpoint === 'number' ? Math.min(0.99, Math.max(0.01, r.midpoint)) : undefined,
        tint: typeof r.tint === 'number' ? Math.min(100, Math.max(0, r.tint)) : undefined,
      } as GradientStop;
    })
    .filter((s): s is GradientStop => s !== null)
    .sort((a, b) => a.offset - b.offset)
    .slice(0, 64);
  while (stops.length < 2)
    stops.push({ offset: stops.length, color: stops.length ? '#ffffff' : '#000000', opacity: 1 });
  const vec = (raw.vector ?? null) as Record<string, unknown> | null;
  const focal = (raw.focal ?? null) as Record<string, unknown> | null;
  const ff = (raw.freeform ?? null) as Record<string, unknown> | null;
  const meshRaw = (raw.mesh ?? null) as Record<string, unknown> | null;
  const rows = Math.min(32, Math.max(1, Math.round(finiteOr(meshRaw?.rows, 2))));
  const cols = Math.min(32, Math.max(1, Math.round(finiteOr(meshRaw?.cols, 2))));
  const meshPoints: MeshPoint[] = [];
  if (meshRaw && Array.isArray(meshRaw.points)) {
    for (const [index, entry] of meshRaw.points.slice(0, rows * cols).entries()) {
      const base = point(entry, index);
      if (!base) continue;
      const r = entry as Record<string, unknown>;
      const handle = (h: unknown) => {
        const hr = (h ?? null) as Record<string, unknown> | null;
        return hr && typeof hr.x === 'number' && typeof hr.y === 'number'
          ? { x: hr.x, y: hr.y }
          : undefined;
      };
      meshPoints.push({ ...base, handleIn: handle(r.handleIn), handleOut: handle(r.handleOut) });
    }
  }
  return {
    type: 'gradient',
    gradientType: ['linear', 'radial', 'freeform', 'mesh'].includes(raw.gradientType as string)
      ? (raw.gradientType as GradientPaint['gradientType'])
      : 'linear',
    angle: finiteOr(raw.angle, 0),
    aspectRatio: Math.min(10, Math.max(0.05, finiteOr(raw.aspectRatio, 1))),
    stops,
    vector: vec
      ? {
          x1: finiteOr(vec.x1, 0),
          y1: finiteOr(vec.y1, 0.5),
          x2: finiteOr(vec.x2, 1),
          y2: finiteOr(vec.y2, 0.5),
        }
      : undefined,
    focal: focal ? { x: clamp01(focal.x, 0.5), y: clamp01(focal.y, 0.5) } : undefined,
    dither: raw.dither === true ? true : undefined,
    strokeMode: ['within', 'along', 'across'].includes(raw.strokeMode as string)
      ? (raw.strokeMode as GradientPaint['strokeMode'])
      : undefined,
    freeform: ff
      ? {
          mode: ff.mode === 'lines' ? 'lines' : 'points',
          spread: Math.min(100, Math.max(1, finiteOr(ff.spread, 50))),
          points: (Array.isArray(ff.points) ? ff.points : [])
            .map(point)
            .filter((p): p is FreeformPoint => p !== null)
            .slice(0, 128),
          lines: (Array.isArray(ff.lines) ? ff.lines : [])
            .map((line, li) => {
              const r = (line ?? {}) as Record<string, unknown>;
              return {
                id: typeof r.id === 'string' && r.id ? r.id : `ff-line-${li + 1}`,
                stops: (Array.isArray(r.stops) ? r.stops : [])
                  .map(point)
                  .filter((p): p is FreeformPoint => p !== null)
                  .slice(0, 64),
              };
            })
            .filter((line) => line.stops.length >= 2)
            .slice(0, 32),
        }
      : undefined,
    mesh: meshRaw ? { rows, cols, points: meshPoints } : undefined,
  };
}

export function normalizeAppearance(input: unknown): Appearance {
  const raw = (input ?? {}) as Record<string, unknown>;
  if (Array.isArray(raw.items)) {
    return {
      opacity: typeof raw.opacity === 'number' ? raw.opacity : 1,
      effects: Array.isArray(raw.effects) ? (raw.effects as LiveEffect[]) : undefined,
      blendMode: (raw.blendMode as BlendMode | undefined) ?? undefined,
      isolateBlending: raw.isolateBlending === true ? true : undefined,
      knockoutGroup: raw.knockoutGroup === true ? true : undefined,
      knockout: raw.knockout === true ? true : undefined,
      stackOrder: Array.isArray(raw.stackOrder)
        ? (raw.stackOrder as unknown[]).filter((id): id is string => typeof id === 'string')
        : undefined,
      graphicStyleId: typeof raw.graphicStyleId === 'string' ? raw.graphicStyleId : undefined,
      items: (raw.items as AppearanceItem[]).map((item) => ({
        ...item,
        paint: normalizePaint(item.paint),
        id: item.id ?? newId(item.kind),
        opacity: item.opacity ?? 1,
        blendMode: item.blendMode ?? 'normal',
        visible: item.visible ?? true,
        stroke: item.kind === 'stroke' ? { ...defaultStrokeStyle(), ...item.stroke } : undefined,
      })),
    };
  }
  // Slice-1 flat appearance { fill, stroke, strokeWidth, opacity }.
  const items: AppearanceItem[] = [];
  if (typeof raw.stroke === 'string') {
    items.push(
      strokeItem(
        solidPaint(raw.stroke),
        typeof raw.strokeWidth === 'number' ? raw.strokeWidth : 1.5,
      ),
    );
  }
  if (typeof raw.fill === 'string') items.push(fillItem(solidPaint(raw.fill)));
  return { items, opacity: typeof raw.opacity === 'number' ? raw.opacity : 1 };
}
export function shapeToSubpaths(node: Extract<VectorNode, { kind: 'shape' }>): Subpath[] {
  return liveShapeSubpaths(node);
}
export function nodeSubpaths(node: VectorNode): Subpath[] {
  if (node.kind === 'path') return node.subpaths;
  if (node.kind === 'shape') return shapeToSubpaths(node);
  if (node.kind === 'group') return node.children.flatMap((child) => nodeSubpaths(child));
  if (node.kind === 'symbol' || node.kind === 'image') {
    // Instance/placed-image box; evaluated artwork comes from evaluateDocument.
    return [
      {
        closed: true,
        anchors: [
          { point: { x: node.x, y: node.y } },
          { point: { x: node.x + node.width, y: node.y } },
          { point: { x: node.x + node.width, y: node.y + node.height } },
          { point: { x: node.x, y: node.y + node.height } },
        ],
      },
    ];
  }
  return (node.glyphSubpaths ?? []).map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => ({
      point: { x: node.x + a.point.x * node.fontSize, y: node.y - a.point.y * node.fontSize },
      inHandle: a.inHandle
        ? { x: node.x + a.inHandle.x * node.fontSize, y: node.y - a.inHandle.y * node.fontSize }
        : undefined,
      outHandle: a.outHandle
        ? { x: node.x + a.outHandle.x * node.fontSize, y: node.y - a.outHandle.y * node.fontSize }
        : undefined,
    })),
  }));
}
/** Flatten Bézier subpaths to polygons (adaptive-enough fixed subdivision). */
export function flattenSubpath(sp: Subpath, steps = 24): Vec[] {
  const pts: Vec[] = [];
  const n = sp.anchors.length;
  if (n === 0) return pts;
  const segments = sp.closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const a = sp.anchors[i];
    const b = sp.anchors[(i + 1) % n];
    const c1 = a.outHandle ?? a.point;
    const c2 = b.inHandle ?? b.point;
    const start = i === 0 ? 0 : 1;
    for (let s = start; s <= steps; s++) {
      const t = s / steps;
      const u = 1 - t;
      pts.push({
        x: u ** 3 * a.point.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t ** 3 * b.point.x,
        y: u ** 3 * a.point.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t ** 3 * b.point.y,
      });
    }
  }
  if (segments === 0) pts.push(sp.anchors[0].point);
  return pts;
}
export type BoundsMode = 'geometric' | 'preview';

/** Widest visible stroke on a node (preview bounds pad by half of it). */
export function widestStrokeWidth(node: VectorNode): number {
  const own = Math.max(
    0,
    ...node.appearance.items
      .filter((item) => item.kind === 'stroke' && item.visible)
      .map((item) => item.stroke?.weight ?? 0),
  );
  if (node.kind !== 'group') return own;
  return Math.max(own, ...node.children.filter((c) => c.visible).map(widestStrokeWidth));
}

export function nodeBounds(
  node: VectorNode,
  mode: BoundsMode = 'geometric',
): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const geometric = geometricNodeBounds(node);
  if (mode !== 'preview') return geometric;
  const pad = widestStrokeWidth(node) / 2;
  return {
    x: geometric.x - pad,
    y: geometric.y - pad,
    width: geometric.width + pad * 2,
    height: geometric.height + pad * 2,
  };
}

function geometricNodeBounds(node: VectorNode): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  if (node.kind === 'text' && node.mode === 'area' && node.width && node.height) {
    return { x: node.x, y: node.y, width: node.width, height: node.height };
  }
  if (node.kind === 'symbol') {
    return { x: node.x, y: node.y, width: node.width, height: node.height };
  }
  if (node.kind === 'group') {
    const boxes = node.children.filter((c) => c.visible).map(geometricNodeBounds);
    if (boxes.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
    const x = Math.min(...boxes.map((b) => b.x));
    const y = Math.min(...boxes.map((b) => b.y));
    return {
      x,
      y,
      width: Math.max(...boxes.map((b) => b.x + b.width)) - x,
      height: Math.max(...boxes.map((b) => b.y + b.height)) - y,
    };
  }
  const pts = nodeSubpaths(node).flatMap((sp) => flattenSubpath(sp, 12));
  if (pts.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
export function translateNode(node: VectorNode, dx: number, dy: number): VectorNode {
  if (node.kind === 'group') {
    return {
      ...node,
      children: node.children.map((child) => translateNode(child, dx, dy)),
      // Linked masks move with the artwork; unlinked masks stay put.
      opacityMask:
        node.opacityMask && node.opacityMask.linked
          ? {
              ...node.opacityMask,
              nodes: node.opacityMask.nodes.map((n) => translateNode(n, dx, dy)),
            }
          : node.opacityMask,
    };
  }
  if (node.kind === 'path') {
    const move = (v?: Vec) => (v ? { x: v.x + dx, y: v.y + dy } : undefined);
    return {
      ...node,
      subpaths: node.subpaths.map((sp) => ({
        closed: sp.closed,
        anchors: sp.anchors.map((a) => ({
          ...a,
          point: move(a.point) as Vec,
          inHandle: move(a.inHandle),
          outHandle: move(a.outHandle),
        })),
      })),
    };
  }
  return { ...node, x: node.x + dx, y: node.y + dy };
}
export function subpathToPathData(sp: Subpath): string {
  const n = sp.anchors.length;
  if (n === 0) return '';
  let d = `M ${fmt(sp.anchors[0].point)}`;
  const segments = sp.closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const a = sp.anchors[i];
    const b = sp.anchors[(i + 1) % n];
    if (a.outHandle || b.inHandle) {
      d += ` C ${fmt(a.outHandle ?? a.point)} ${fmt(b.inHandle ?? b.point)} ${fmt(b.point)}`;
    } else {
      d += ` L ${fmt(b.point)}`;
    }
  }
  return sp.closed ? `${d} Z` : d;
}
const fmt = (v: Vec) => `${round(v.x)} ${round(v.y)}`;
export const round = (n: number) => Math.round(n * 1000) / 1000;
