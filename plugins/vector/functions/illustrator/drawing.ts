/**
 * Drawing tools engine (.agents/requirements/illustrator-editor.md slice 14,
 * parity §3): Pen, Add/Delete Anchor Point, Anchor Point, Curvature,
 * Pencil, Smooth, Path Eraser, Join, Knife, Blob Brush, Eraser,
 * drawing modes, snap/smart-guide/constrain helpers and stylus nib
 * maths. Pure shared client/server: the panel uses these for latency,
 * the server router wraps them as MCP tools. Coordinates are points,
 * y-down. No profile special cases: every tool is general artwork
 * editing over the shared document model.
 */

/** Split into declaration parts under ./drawing/ so no single file is a god-file. */
export { addAnchorAtPoint } from './drawing/add-anchor-at-point';
export { blobOutline } from './drawing/blob-outline';
export { buildPenSubpath } from './drawing/build-pen-subpath';
export { constrainDrawingPoint } from './drawing/constrain-drawing-point';
export { continuePenPath } from './drawing/continue-pen-path';
export { convertAnchor } from './drawing/convert-anchor';
export { convertAnchorAtPoint } from './drawing/convert-anchor-at-point';
export { curvatureSubpath } from './drawing/curvature-subpath';
export { defaultDrawingOptions } from './drawing/default-drawing-options';
export { deleteAnchorAtPoint } from './drawing/delete-anchor-at-point';
export type {
  DrawingOptions,
  PenAnchorInput,
} from './drawing/drawing-types';
export { editCurvaturePath } from './drawing/edit-curvature-path';
export { editPathWithPencil } from './drawing/edit-path-with-pencil';
export { erasePathSections } from './drawing/erase-path-sections';
export { eraserStroke } from './drawing/eraser-stroke';
export { findOpenEndpoint } from './drawing/find-open-endpoint';
export { insertWithDrawingMode } from './drawing/insert-with-drawing-mode';
export { joinWithBrush } from './drawing/join-with-brush';
export { knifeCut } from './drawing/knife-cut';
export { mergeBlob } from './drawing/merge-blob';
export { nearestAnchor } from './drawing/nearest-anchor';
export { normalizeDrawingOptions } from './drawing/normalize-drawing-options';
export { pencilSubpath } from './drawing/pencil-subpath';
export { smartGuides } from './drawing/smart-guides';
export { smoothSubpaths } from './drawing/smooth-subpaths';
export { snapDrawingPoint } from './drawing/snap-drawing-point';
export { stylusNibFactor } from './drawing/stylus-nib-factor';
export type {
  DrawingMode,
  SmartGuide,
  SnapResult,
  StylusSample,
} from './drawing/stylus-types';
