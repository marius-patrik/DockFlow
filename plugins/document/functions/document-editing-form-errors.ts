import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import type { FormFieldError } from '@dockflow/lib/form-errors/form-error-types';

export interface DocumentEditingFormMessages {
  required: string;
  exceptions: string;
  replaceFrom: string;
  replaceWith: string;
  autoTextName: string;
  autoText: string;
  selectFirst: string;
}

/** Errors each Document Editing form explains on a failed submit. */
export function documentEditingFormErrors(
  form: 'exception' | 'replacement' | 'autoText',
  values: {
    exceptionDraft: string;
    replaceFrom: string;
    replaceTo: string;
    autoTextName: string;
    selectionEmpty: boolean;
  },
  messages: DocumentEditingFormMessages,
): FormFieldError[] {
  if (form === 'exception') {
    return collectFormErrors([
      {
        fieldId: 'document-exception',
        label: messages.exceptions,
        message: values.exceptionDraft.trim() ? null : messages.required,
      },
    ]);
  }
  if (form === 'replacement') {
    return collectFormErrors([
      {
        fieldId: 'document-replace-from',
        label: messages.replaceFrom,
        message: values.replaceFrom.trim() ? null : messages.required,
      },
      {
        fieldId: 'document-replace-with',
        label: messages.replaceWith,
        message: values.replaceTo ? null : messages.required,
      },
    ]);
  }
  return collectFormErrors([
    {
      fieldId: 'document-autotext-name',
      label: messages.autoTextName,
      message: values.autoTextName.trim() ? null : messages.required,
    },
    {
      fieldId: 'document-autotext-name',
      label: messages.autoText,
      message: values.selectionEmpty ? messages.selectFirst : null,
    },
  ]);
}
