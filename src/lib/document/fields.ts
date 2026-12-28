/**
 * Document fields engine (Word parity §11): field catalogue, instruction
 * parser, evaluator, format switches, and document-JSON update.
 * Contract: docs/plans/document-fields.md. Pure; context is injected.
 */

export type {
  DocumentField,
  FieldBookmark,
  FieldCatalogueEntry,
  FieldCategory,
  FieldContext,
  FieldStatus,
  ParsedField,
} from './fields/part-01';
/** Split into declaration parts under ./fields/ so no single file is a god-file. */
export {
  applyGeneralFormat,
  FIELD_CATEGORIES,
  formatDatePicture,
  formatNumericPicture,
  normalizeField,
  parseFieldInstruction,
  toRoman,
} from './fields/part-01';
export { evaluateFormula } from './fields/part-02';
export type { CollectedField, FieldUpdateReport } from './fields/part-03';
export {
  collectFields,
  defaultFieldInstruction,
  evaluateField,
  fieldCatalogue,
  fieldNavigation,
  fieldTypst,
  updateAllFields,
} from './fields/part-03';
export { FIELD_CATALOGUE } from './fields-catalogue';
