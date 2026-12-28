/**
 * Drawing tools engine (docs/plans/illustrator-editor.md slice 14,
 * parity §3): Pen, Add/Delete Anchor Point, Anchor Point, Curvature,
 * Pencil, Smooth, Path Eraser, Join, Knife, Blob Brush, Eraser,
 * drawing modes, snap/smart-guide/constrain helpers and stylus nib
 * maths. Pure shared client/server: the panel uses these for latency,
 * the server router wraps them as MCP tools. Coordinates are points,
 * y-down. No profile special cases: every tool is general artwork
 * editing over the shared document model.
 */

/** Split into declaration parts under ./drawing/ so no single file is a god-file. */
export {
  defaultDrawingOptions,
  normalizeDrawingOptions,
  penAnchor,
  buildPenSubpath,
  findOpenEndpoint,
  continuePenPath,
  convertAnchor,
  nearestAnchor,
  nearestSegment,
  addAnchorAtPoint,
  deleteAnchorAtPoint,
  convertAnchorAtPoint,
  curvatureSubpath,
  editCurvaturePath,
  pencilSubpath,
  editPathWithPencil,
  smoothSubpaths,
  erasePathSections,
} from './drawing/part-01';
export type {
  DrawingOptions,
  PenAnchorInput,
  AnchorHit,
  SegmentHit,
  CurvatureEdit,
} from './drawing/part-01';
export {
  joinWithBrush,
  knifeCut,
  stylusNibFactor,
  blobOutline,
  mergeBlob,
  eraserStroke,
  insertWithDrawingMode,
  snapDrawingPoint,
  smartGuides,
  constrainDrawingPoint,
} from './drawing/part-02';
export type { StylusSample, DrawingMode, SnapResult, SmartGuide } from './drawing/part-02';
