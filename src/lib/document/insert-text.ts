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

/** Split into declaration parts under ./insert-text/ so no single file is a god-file. */
export {
  TEXT_OBJECT_KINDS,
  TEXT_BOX_FILL_KINDS,
  TEXT_BOX_OUTLINE_DASHES,
  TEXT_BOX_EFFECTS,
  TEXT_BOX_AUTOFIT,
  TEXT_BOX_WRAP,
  TEXT_BOX_VERTICAL_ALIGN,
  WORDART_TRANSFORMS,
  newTextObjectId,
  normalizeTextObject,
  TEXT_BOX_GALLERY,
  applyTextBoxGallery,
  WORDART_GALLERY,
  applyWordArtStyle,
  defaultWordArt,
  textBoxCapacity,
  textObjectSvg,
  textObjectBoxStyle,
  textObjectToText,
} from './insert-text/part-01';
export type {
  TextObjectKind,
  WordArtTransform,
  DocumentTextObject,
  TextBoxGalleryEntry,
  WordArtStyle,
} from './insert-text/part-01';
export {
  linkTextBoxes,
  breakTextBoxLink,
  textBoxChain,
  flowLinkedText,
  BUILDING_BLOCK_CATEGORIES,
  DOCUMENT_PROPERTIES,
  FIELD_TYPES,
  BUILDING_BLOCKS,
  normalizeBuildingBlock,
  searchBuildingBlocks,
  upsertBuildingBlock,
  deleteBuildingBlock,
  resolveField,
  resolveBuildingBlock,
  DATE_TIME_FORMATS,
  formatDateTime,
  dateTimeFieldToken,
  resolveDateTimeTokens,
  defaultSignatureLine,
  signSignatureLine,
  OBJECT_TYPES,
  defaultEmbeddedObject,
  convertEmbeddedObject,
  HORIZONTAL_LINE_STYLES,
  horizontalLineObject,
  DROP_CAP_MODES,
  normalizeDropCap,
  dropCapAttrs,
} from './insert-text/part-02';
export type {
  LinkedFlowResult,
  BuildingBlockCategory,
  BuildingBlock,
  BuildingBlockContext,
  DropCapMode,
  DropCap,
} from './insert-text/part-02';
