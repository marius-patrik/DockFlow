/**
 * Illustrator scene model (.agents/requirements/illustrator-editor.md §2, slice 1).
 * Shared client/server: server owns geometry ops, client renders.
 * Coordinates are points, y-down, one shared canvas; artboards frame it.
 */

export type { BoundsMode } from './model/bounds-mode';
export { createDocument } from './model/create-document';
export { defaultAppearance } from './model/default-appearance';
export { defaultBrush } from './model/default-brush';
export { defaultLayer } from './model/default-layer';
export { defaultStrokeStyle } from './model/default-stroke-style';
export { fillItem } from './model/fill-item';
export { flattenSubpath } from './model/flatten-subpath';
export type {
  ActionDef,
  ActionStep,
  Artboard,
  BrushDef,
  CompoundShapeOp,
  CornerType,
  DataSet,
  DimensionSpec,
  ExportAsset,
  ExportFormatRow,
  ExportHistoryEntry,
  GraphSpec,
  GraphType,
  GuideDef,
  LayerDef,
  LivePaintEdge,
  LivePaintFace,
  LivePaintGapSize,
  LivePaintSpec,
  LiveShape,
  PerspectiveGrid,
  SavedSelection,
  SliceDef,
  SymbolDef,
  SymbolNode,
  TextNode,
  TypeOnPathEffect,
  VariableDef,
  VectorDocument,
  VectorNode,
} from './model/model-entities';
export { newId } from './model/model-entities';
export type {
  Anchor,
  Appearance,
  AppearanceItem,
  BlendMode,
  BlendSpec,
  BrushArtwork,
  BrushKind,
  CharacterAttrs,
  ColorGroup,
  EnvelopeSpec,
  FreeformPoint,
  GradientPaint,
  GradientStop,
  GraphicStyle,
  HyphenationOptions,
  JustificationOptions,
  KeepOptions,
  LiveEffect,
  LiveEffectKind,
  MeshPoint,
  Paint,
  ParagraphAlign,
  ParagraphAttrs,
  PatternMotif,
  PatternPaint,
  PatternTileType,
  RepeatSpec,
  StrokeStyle,
  Subpath,
  Swatch,
  SwatchColorMode,
  TabStop,
  ThreeDParams,
  TouchTypeChar,
  TypeAreaOptions,
  Vec,
  WarpStyle,
  WidthPoint,
} from './model/model-types';
/** Split into declaration parts under ./model/ so no single file is a god-file. */
export {
  BLEND_MODES,
  WARP_STYLES,
} from './model/model-types';
export { nodeBounds } from './model/node-bounds';
export { nodeSubpaths } from './model/node-subpaths';
export { normalizeAppearance } from './model/normalize-appearance';
export { normalizeDocument } from './model/normalize-document';
export { normalizePaint } from './model/normalize-paint';
export { round } from './model/round';
export { shapeToSubpaths } from './model/shape-to-subpaths';
export { solidPaint } from './model/solid-paint';
export { strokeItem } from './model/stroke-item';
export { subpathToPathData } from './model/subpath-to-path-data';
export { translateNode } from './model/translate-node';
export { widestStrokeWidth } from './model/widest-stroke-width';
