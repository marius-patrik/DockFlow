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

export type {
  AnchorHit,
  CurvatureEdit,
  DrawingOptions,
  PenAnchorInput,
  SegmentHit,
} from './drawing/part-01';
/** Split into declaration parts under ./drawing/ so no single file is a god-file. */
export {
  addAnchorAtPoint,
  buildPenSubpath,
  continuePenPath,
  convertAnchor,
  convertAnchorAtPoint,
  curvatureSubpath,
  defaultDrawingOptions,
  deleteAnchorAtPoint,
  editCurvaturePath,
  editPathWithPencil,
  erasePathSections,
  findOpenEndpoint,
  nearestAnchor,
  nearestSegment,
  normalizeDrawingOptions,
  penAnchor,
  pencilSubpath,
  smoothSubpaths,
} from './drawing/part-01';
export type { DrawingMode, SmartGuide, SnapResult, StylusSample } from './drawing/part-02';
export {
  blobOutline,
  constrainDrawingPoint,
  eraserStroke,
  insertWithDrawingMode,
  joinWithBrush,
  knifeCut,
  mergeBlob,
  smartGuides,
  snapDrawingPoint,
  stylusNibFactor,
} from './drawing/part-02';
