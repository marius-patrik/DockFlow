/**
 * Slice 20 (§35): the 68 gallery filters — Blur Gallery, the missing
 * Distort/Pixelate/Render/Stylize/Other filters, and the full Artistic,
 * Brush Strokes, Sketch and Texture families, plus the five workspace
 * filters in one-shot form. Deterministic (seeded), alpha-preserving on
 * opaque input; selection masking and smart-filter opacity are applied by
 * applyFilterRaw in image-filters.ts, which delegates here.
 * Artistic/sketch/texture results are deterministic approximations of
 * Adobe's proprietary algorithms (contract: .agents/requirements/image-filter-verification.md).
 */

export type { GalleryFilterId } from './image-filter-gallery/part-01';
/** Split into declaration parts under ./image-filter-gallery/ so no single file is a god-file. */
export { GALLERY_FILTER_IDS } from './image-filter-gallery/part-01';
export { applyGalleryFilterRaw } from './image-filter-gallery/part-02';
