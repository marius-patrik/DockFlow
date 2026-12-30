/**
 * Image slice 7 merges: HDR Pro, Photomerge panorama, focus stacking and
 * image-stack statistics over aligned layers (.agents/notes/plans/photoshop-editor.md
 * §8 slice 7). Deterministic integer-shift alignment + feather/weighted
 * blending, server-side, auto-MCP via image.* procedures.
 *
 * Migration barrel: implementations live one function per file in
 * `packages/server/src/image-merge/`; this path re-exports the same public API.
 */
export { alignShift } from './image-merge/align-shift';
export { focusStackLayers } from './image-merge/focus-stack-layers';
export { hdrAcrSettings } from './image-merge/hdr-acr-settings';
export { hdrAlignShift } from './image-merge/hdr-align-shift';
export { hdrDeghostMask } from './image-merge/hdr-deghost-mask';
export { applyHdrToningCurve } from './image-merge/hdr-toning-curve';
export { importRawImage } from './image-merge/import-raw-image';
export { mergeHdrLayers } from './image-merge/merge-hdr-layers';
export { photomergeLayers } from './image-merge/photomerge-layers';
export { stackStatisticsLayers } from './image-merge/stack-statistics-layers';
