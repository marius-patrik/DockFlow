import { smartArtBoxStyle } from '@dockflow/plugin-document/functions/smartart/smart-art-box-style';
import { smartArtSvg } from '@dockflow/plugin-document/functions/smartart/smart-art-svg';
import { smartArtToShapes } from '@dockflow/plugin-document/functions/smartart/smart-art-to-shapes';

/**
 * Word Insert > Illustrations > SmartArt engine (parity §3): layout
 * catalogue as data (8 categories × 3 layouts), the DocumentSmartArt
 * model with junk-repair normalisation, computed layout geometry,
 * deterministic SVG rendering, colour schemes/styles, text-pane
 * operations (add/remove/move/promote/demote), reset and convert to
 * text/shapes. Pure — shared by the editor SmartArt bar, the node
 * view and the server document.insert.smartArt* procedures
 * (auto-MCP). Contract: .agents/requirements/document-smartart.md.
 */

export type {
  DocumentSmartArt,
  SmartArtCategory,
} from '@dockflow/plugin-document/functions/smartart/part-01';
/** Split into declaration parts under ./smartart/ so no single file is a god-file. */
export {
  addSmartArtItem,
  changeSmartArtLayout,
  defaultSmartArt,
  moveSmartArtItem,
  normalizeSmartArt,
  removeSmartArtItem,
  resetSmartArt,
  SMARTART_CATEGORIES,
  SMARTART_COLOUR_SCHEMES,
  SMARTART_LAYOUTS,
  SMARTART_STYLES,
  setSmartArtItemLevel,
  setSmartArtItemText,
  smartArtToText,
} from '@dockflow/plugin-document/functions/smartart/part-01';
export { smartArtGeometry } from '@dockflow/plugin-document/functions/smartart/part-02';
export { smartArtBoxStyle, smartArtSvg, smartArtToShapes };
