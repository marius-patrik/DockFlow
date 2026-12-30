import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import type { FormFieldError } from '@dockflow/lib/form-errors/form-error-types';

/**
 * Create-table validation (UX phase 31): the table name, then every
 * blank column name in column order — the summary names which
 * column is missing instead of a silently disabled Create button.
 */
export function validateCreateTableDraft(
  draft: { name: string; columnNames: string[] },
  messages: { required: string; tableNameLabel: string; columnLabel: (index: number) => string },
): FormFieldError[] {
  return collectFormErrors([
    {
      fieldId: 'create-table-name',
      label: messages.tableNameLabel,
      message: draft.name.trim() ? null : messages.required,
    },
    ...draft.columnNames.map((columnName, index) => ({
      fieldId: `create-table-column-${index}`,
      label: messages.columnLabel(index),
      message: columnName.trim() ? null : messages.required,
    })),
  ]);
}
