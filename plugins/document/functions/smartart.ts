/**
 * Word Insert > Illustrations > SmartArt engine (parity §3): layout
 * catalogue as data (8 categories × 3 layouts), the DocumentSmartArt
 * model with junk-repair normalisation, computed layout geometry,
 * deterministic SVG rendering, colour schemes/styles, text-pane
 * operations (add/remove/move/promote/demote), reset and convert to
 * text/shapes. Pure — shared by the editor SmartArt bar, the node
 * view and the server document.insert.smartArt* procedures
 * (auto-MCP). Contract: .agents/notes/requirements/document-smartart.md.
 */

/** Split into declaration parts under ./smartart/ so no single file is a god-file. */
export { addSmartArtItem } from './smartart/add-smart-art-item';
export { changeSmartArtLayout } from './smartart/change-smart-art-layout';
export { defaultSmartArt } from './smartart/default-smart-art';
export { moveSmartArtItem } from './smartart/move-smart-art-item';
export { normalizeSmartArt } from './smartart/normalize-smart-art';
export { removeSmartArtItem } from './smartart/remove-smart-art-item';
export { resetSmartArt } from './smartart/reset-smart-art';
export { setSmartArtItemLevel } from './smartart/set-smart-art-item-level';
export { setSmartArtItemText } from './smartart/set-smart-art-item-text';
export { smartArtBoxStyle } from './smartart/smart-art-box-style';
export { smartArtGeometry } from './smartart/smart-art-geometry';
export { smartArtSvg } from './smartart/smart-art-svg';
export { smartArtToShapes } from './smartart/smart-art-to-shapes';
export { smartArtToText } from './smartart/smart-art-to-text';
export type {
  DocumentSmartArt,
  SmartArtCategory,
} from './smartart/smartart-model';
export {
  SMARTART_CATEGORIES,
  SMARTART_COLOUR_SCHEMES,
  SMARTART_LAYOUTS,
  SMARTART_STYLES,
} from './smartart/smartart-model';
