import type {
  Appearance,
  BlendSpec,
  BrushArtwork,
  BrushColorization,
  BrushKind,
  BrushVariation,
  CharacterAttrs,
  CharacterStyle,
  ColorGroup,
  EnvelopeSpec,
  GraphicStyle,
  Paint,
  ParagraphAttrs,
  ParagraphStyle,
  RepeatSpec,
  StoryOptions,
  Subpath,
  Swatch,
  TextWrapOptions,
  TouchTypeChar,
  TypeAreaOptions,
  Vec,
  WidthPoint,
} from './model-types';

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
export let counter = 0;
export function newId(prefix = 'node'): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}
