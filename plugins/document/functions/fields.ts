/**
 * Document fields engine (Word parity §11): field catalogue, instruction
 * parser, evaluator, format switches, and document-JSON update.
 * Contract: .agents/notes/requirements/document-fields.md. Pure; context is injected.
 */

/** Split into declaration parts under ./fields/ so no single file is a god-file. */
export { applyGeneralFormat } from './fields/apply-general-format';
export { collectFields } from './fields/collect-fields';
export { defaultFieldInstruction } from './fields/default-field-instruction';
export { evaluateField } from './fields/evaluate-field';
export { evaluateFormula } from './fields/evaluate-formula';
export { fieldCatalogue } from './fields/field-catalogue';
export { fieldNavigation } from './fields/field-navigation';
export type {
  FieldCatalogueEntry,
  FieldCategory,
  FieldContext,
  FieldStatus,
} from './fields/field-types';
export { FIELD_CATEGORIES } from './fields/field-types';
export { fieldTypst } from './fields/field-typst';
export { formatDatePicture } from './fields/format-date-picture';
export { formatNumericPicture } from './fields/format-numeric-picture';
export { normalizeField } from './fields/normalize-field';
export { parseFieldInstruction } from './fields/parse-field-instruction';
export { updateAllFields } from './fields/update-all-fields';
export { FIELD_CATALOGUE } from './fields-catalogue';
