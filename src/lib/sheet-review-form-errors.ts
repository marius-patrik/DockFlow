import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import type { FormFieldError } from '@/lib/form-errors/form-error-types';
import { sheetReviewReplyFieldId } from '@/lib/sheet-review-reply-field-id';

export interface SheetReviewFormMessages {
  required: string;
  invalidRef: string;
  cellRef: string;
  author: string;
  text: string;
  reply: string;
}

export interface SheetReviewFormValues {
  ref: string;
  author: string;
  text: string;
  reply: string;
  commentId?: string;
}

/**
 * Errors the sheet review forms explain on a failed submit (TODO
 * row 71): adding a comment/note needs a valid cell ref, an author
 * and text; replying needs an author and reply text. Valid values
 * produce no errors, so the submit proceeds.
 */
export function sheetReviewFormErrors(
  form: 'add' | 'reply',
  values: SheetReviewFormValues,
  messages: SheetReviewFormMessages,
): FormFieldError[] {
  if (form === 'reply') {
    return collectFormErrors([
      {
        fieldId: 'sheet-review-author',
        label: messages.author,
        message: values.author.trim() ? null : messages.required,
      },
      {
        fieldId: sheetReviewReplyFieldId(values.commentId ?? ''),
        label: messages.reply,
        message: values.reply.trim() ? null : messages.required,
      },
    ]);
  }
  const ref = values.ref.trim();
  return collectFormErrors([
    {
      fieldId: 'sheet-review-ref',
      label: messages.cellRef,
      message: !ref
        ? messages.required
        : /^[A-Za-z]{1,3}\d{1,7}$/.test(ref)
          ? null
          : messages.invalidRef,
    },
    {
      fieldId: 'sheet-review-author',
      label: messages.author,
      message: values.author.trim() ? null : messages.required,
    },
    {
      fieldId: 'sheet-review-text',
      label: messages.text,
      message: values.text.trim() ? null : messages.required,
    },
  ]);
}
