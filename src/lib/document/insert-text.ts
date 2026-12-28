/**
 * Word Insert > Text engine (parity §3): text boxes (gallery, draw,
 * formatting, linked chains with text flow), Quick Parts / Building
 * Blocks (AutoText, document properties, fields, organizer), WordArt
 * gallery + transforms, drop cap, signature line, date & time
 * formats, embedded objects and horizontal lines. Pure — shared by
 * the editor Text bar, the text-object node view and the server
 * document.insert.* procedures (auto-MCP).
 * Contract: docs/plans/document-insert-text.md.
 */

export type {
  DocumentTextObject,
  TextBoxGalleryEntry,
  TextObjectKind,
  WordArtStyle,
  WordArtTransform,
} from './insert-text/part-01';
/** Split into declaration parts under ./insert-text/ so no single file is a god-file. */
export {
  applyTextBoxGallery,
  applyWordArtStyle,
  defaultWordArt,
  newTextObjectId,
  normalizeTextObject,
  TEXT_BOX_AUTOFIT,
  TEXT_BOX_EFFECTS,
  TEXT_BOX_FILL_KINDS,
  TEXT_BOX_GALLERY,
  TEXT_BOX_OUTLINE_DASHES,
  TEXT_BOX_VERTICAL_ALIGN,
  TEXT_BOX_WRAP,
  TEXT_OBJECT_KINDS,
  textBoxCapacity,
  textObjectBoxStyle,
  textObjectSvg,
  textObjectToText,
  WORDART_GALLERY,
  WORDART_TRANSFORMS,
} from './insert-text/part-01';
export type {
  BuildingBlock,
  BuildingBlockCategory,
  BuildingBlockContext,
  DropCap,
  DropCapMode,
  LinkedFlowResult,
} from './insert-text/part-02';
export {
  BUILDING_BLOCK_CATEGORIES,
  BUILDING_BLOCKS,
  breakTextBoxLink,
  convertEmbeddedObject,
  DATE_TIME_FORMATS,
  DOCUMENT_PROPERTIES,
  DROP_CAP_MODES,
  dateTimeFieldToken,
  defaultEmbeddedObject,
  defaultSignatureLine,
  deleteBuildingBlock,
  dropCapAttrs,
  FIELD_TYPES,
  flowLinkedText,
  formatDateTime,
  HORIZONTAL_LINE_STYLES,
  horizontalLineObject,
  linkTextBoxes,
  normalizeBuildingBlock,
  normalizeDropCap,
  OBJECT_TYPES,
  resolveBuildingBlock,
  resolveDateTimeTokens,
  resolveField,
  searchBuildingBlocks,
  signSignatureLine,
  textBoxChain,
  upsertBuildingBlock,
} from './insert-text/part-02';
