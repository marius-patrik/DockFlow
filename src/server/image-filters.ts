/**
 * Image slice 4: retouch + classic filters (docs/plans/photoshop-editor.md
 * §8 slice 4). Pure server pixel work on raw RGBA buffers; the selection is
 * passed in as a per-pixel alpha mask (0..1) so this module stays free of
 * the document model and the compositor can reuse it for smart filters.
 * Every operation is deterministic (seeded noise) and selection-aware.
 */

/** Split into declaration parts under ./image-filters/ so no single file is a god-file. */
export type { ClassicFilterId, FilterId, FilterParams, SmartFilter } from './image-filters/part-01';
export { applyFilterRaw, applyFilterToLayer } from './image-filters/part-02';
export type { RetouchTool, RetouchStroke } from './image-filters/part-02';
export { applyRetouchStroke, contentAwareFillLayer, patchLayer } from './image-filters/part-03';
