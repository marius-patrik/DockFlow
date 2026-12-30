/**
 * Word Insert > Text engine (parity §3): text boxes (gallery, draw,
 * formatting, linked chains with text flow), Quick Parts / Building
 * Blocks (AutoText, document properties, fields, organizer), WordArt
 * gallery + transforms, drop cap, signature line, date & time
 * formats, embedded objects and horizontal lines. Pure — shared by
 * the editor Text bar, the text-object node view and the server
 * document.insert.* procedures (auto-MCP).
 * Contract: .agents/notes/requirements/document-insert-text.md.
 */

/** Split into declaration parts under ./insert-text/ so no single file is a god-file. */
export { applyTextBoxGallery } from './insert-text/apply-text-box-gallery';
export { applyWordArtStyle } from './insert-text/apply-word-art-style';
export { breakTextBoxLink } from './insert-text/break-text-box-link';
export type {
  BuildingBlock,
  BuildingBlockCategory,
} from './insert-text/building-block-types';
export {
  BUILDING_BLOCK_CATEGORIES,
  BUILDING_BLOCKS,
  DATE_TIME_FORMATS,
  DOCUMENT_PROPERTIES,
  FIELD_TYPES,
  HORIZONTAL_LINE_STYLES,
  OBJECT_TYPES,
} from './insert-text/building-block-types';
export { convertEmbeddedObject } from './insert-text/convert-embedded-object';
export { dateTimeFieldToken } from './insert-text/date-time-field-token';
export { defaultEmbeddedObject } from './insert-text/default-embedded-object';
export { defaultSignatureLine } from './insert-text/default-signature-line';
export { defaultWordArt } from './insert-text/default-word-art';
export { deleteBuildingBlock } from './insert-text/delete-building-block';
export { dropCapAttrs } from './insert-text/drop-cap-attrs';
export { flowLinkedText } from './insert-text/flow-linked-text';
export { formatDateTime } from './insert-text/format-date-time';
export { horizontalLineObject } from './insert-text/horizontal-line-object';
export { linkTextBoxes } from './insert-text/link-text-boxes';
export { normalizeBuildingBlock } from './insert-text/normalize-building-block';
export { normalizeDropCap } from './insert-text/normalize-drop-cap';
export { normalizeTextObject } from './insert-text/normalize-text-object';
export { resolveBuildingBlock } from './insert-text/resolve-building-block';
export { resolveDateTimeTokens } from './insert-text/resolve-date-time-tokens';
export { searchBuildingBlocks } from './insert-text/search-building-blocks';
export { signSignatureLine } from './insert-text/sign-signature-line';
export { textBoxCapacity } from './insert-text/text-box-capacity';
export { textBoxChain } from './insert-text/text-box-chain';
export { textObjectBoxStyle } from './insert-text/text-object-box-style';
export { textObjectSvg } from './insert-text/text-object-svg';
export { textObjectToText } from './insert-text/text-object-to-text';
export type { DocumentTextObject } from './insert-text/text-object-types';
export {
  TEXT_BOX_AUTOFIT,
  TEXT_BOX_EFFECTS,
  TEXT_BOX_FILL_KINDS,
  TEXT_BOX_GALLERY,
  TEXT_BOX_OUTLINE_DASHES,
  TEXT_BOX_VERTICAL_ALIGN,
  TEXT_BOX_WRAP,
  WORDART_GALLERY,
  WORDART_TRANSFORMS,
} from './insert-text/text-object-types';
export { upsertBuildingBlock } from './insert-text/upsert-building-block';
