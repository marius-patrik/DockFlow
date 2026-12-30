import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import type { FormFieldError } from '@dockflow/lib/form-errors/form-error-types';

export interface SchematicHierarchyFormMessages {
  required: string;
  sheetName: string;
  sheetFromSelection: string;
  selectSymbolsFirst: string;
  pinName: string;
}

/** Errors each schematic hierarchy form explains on a failed submit. */
export function schematicHierarchyFormErrors(
  form: 'sheet' | 'sheetFromSelection' | 'pin',
  values: {
    sheetName: string;
    selectedSymbolCount: number;
    pinName: string;
  },
  messages: SchematicHierarchyFormMessages,
): FormFieldError[] {
  if (form === 'pin') {
    return collectFormErrors([
      {
        fieldId: 'kicad-sheet-pin-name',
        label: messages.pinName,
        message: values.pinName.trim() ? null : messages.required,
      },
    ]);
  }
  const entries = [
    {
      fieldId: 'kicad-sheet-name',
      label: messages.sheetName,
      message: values.sheetName.trim() ? null : messages.required,
    },
  ];
  if (form === 'sheetFromSelection') {
    entries.push({
      fieldId: 'kicad-sheet-name',
      label: messages.sheetFromSelection,
      message: values.selectedSymbolCount === 0 ? messages.selectSymbolsFirst : null,
    });
  }
  return collectFormErrors(entries);
}
