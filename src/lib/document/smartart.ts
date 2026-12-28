/**
 * Word Insert > Illustrations > SmartArt engine (parity §3): layout
 * catalogue as data (8 categories × 3 layouts), the DocumentSmartArt
 * model with junk-repair normalisation, computed layout geometry,
 * deterministic SVG rendering, colour schemes/styles, text-pane
 * operations (add/remove/move/promote/demote), reset and convert to
 * text/shapes. Pure — shared by the editor SmartArt bar, the node
 * view and the server document.insert.smartArt* procedures
 * (auto-MCP). Contract: docs/plans/document-smartart.md.
 */

/** Split into declaration parts under ./smartart/ so no single file is a god-file. */
export {
  SMARTART_CATEGORIES,
  SMARTART_LAYOUTS,
  smartArtLayout,
  SMARTART_COLOUR_SCHEMES,
  SMARTART_STYLES,
  sampleSmartArtItems,
  normalizeSmartArt,
  defaultSmartArt,
  changeSmartArtLayout,
  resetSmartArt,
  addSmartArtItem,
  removeSmartArtItem,
  moveSmartArtItem,
  setSmartArtItemLevel,
  setSmartArtItemText,
  smartArtToText,
} from './smartart/part-01';
export type {
  SmartArtCategory,
  SmartArtLayout,
  SmartArtColour,
  SmartArtColourScheme,
  SmartArtStyle,
  SmartArtItem,
  DocumentSmartArt,
  SmartArtNodeShape,
  SmartArtNode,
  SmartArtConnector,
  SmartArtGeometry,
} from './smartart/part-01';
export {
  smartArtGeometry,
  smartArtSvg,
  smartArtToShapes,
  smartArtBoxStyle,
} from './smartart/part-02';
