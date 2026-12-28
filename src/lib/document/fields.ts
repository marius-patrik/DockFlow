/**
 * Document fields engine (Word parity §11): field catalogue, instruction
 * parser, evaluator, format switches, and document-JSON update.
 * Contract: docs/plans/document-fields.md. Pure; context is injected.
 */

/** Split into declaration parts under ./fields/ so no single file is a god-file. */
export {
  FIELD_CATEGORIES,
  normalizeField,
  parseFieldInstruction,
  formatDatePicture,
  formatNumericPicture,
  toRoman,
  applyGeneralFormat,
} from './fields/part-01';
export type {
  FieldCategory,
  FieldStatus,
  FieldCatalogueEntry,
  DocumentField,
  FieldBookmark,
  FieldContext,
  ParsedField,
} from './fields/part-01';
export { evaluateFormula } from './fields/part-02';
export {
  evaluateField,
  defaultFieldInstruction,
  collectFields,
  updateAllFields,
  fieldNavigation,
  fieldTypst,
  fieldCatalogue,
} from './fields/part-03';
export type { CollectedField, FieldUpdateReport } from './fields/part-03';
export { FIELD_CATALOGUE } from './fields-catalogue';
