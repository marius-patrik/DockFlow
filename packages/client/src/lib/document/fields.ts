import { collectFields } from '@dockflow/plugin-document/functions/fields/collect-fields';
import { defaultFieldInstruction } from '@dockflow/plugin-document/functions/fields/default-field-instruction';
import { fieldCatalogue } from '@dockflow/plugin-document/functions/fields/field-catalogue';
import { fieldNavigation } from '@dockflow/plugin-document/functions/fields/field-navigation';
import { fieldTypst } from '@dockflow/plugin-document/functions/fields/field-typst';
import { updateAllFields } from '@dockflow/plugin-document/functions/fields/update-all-fields';

/**
 * Document fields engine (Word parity §11): field catalogue, instruction
 * parser, evaluator, format switches, and document-JSON update.
 * Contract: .agents/requirements/document-fields.md. Pure; context is injected.
 */

export type {
  FieldCatalogueEntry,
  FieldCategory,
  FieldContext,
  FieldStatus,
} from '@dockflow/plugin-document/functions/fields/part-01';
/** Split into declaration parts under ./fields/ so no single file is a god-file. */
export {
  applyGeneralFormat,
  FIELD_CATEGORIES,
  formatDatePicture,
  formatNumericPicture,
  normalizeField,
  parseFieldInstruction,
} from '@dockflow/plugin-document/functions/fields/part-01';
export { evaluateFormula } from '@dockflow/plugin-document/functions/fields/part-02';
export { evaluateField } from '@dockflow/plugin-document/functions/fields/part-03';
export { FIELD_CATALOGUE } from '@dockflow/plugin-document/functions/fields-catalogue';
export {
  collectFields,
  defaultFieldInstruction,
  fieldCatalogue,
  fieldNavigation,
  fieldTypst,
  updateAllFields,
};
