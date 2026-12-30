import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import type { FormFieldError } from '@dockflow/lib/form-errors/form-error-types';

export interface CadCollaborationFormMessages {
  required: string;
  email: string;
  emailInvalid: string;
  comment: string;
  reply: string;
  queueOffline: string;
  queueNeedsSavedVersion: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Errors each CAD collaboration form explains on a failed submit. */
export function cadCollaborationFormErrors(
  form: 'share' | 'comment' | 'queue' | 'reply',
  values: {
    email: string;
    commentBody: string;
    replyBody: string;
    replyFieldId: string;
    designUpdatedAt: string | null | undefined;
  },
  messages: CadCollaborationFormMessages,
): FormFieldError[] {
  if (form === 'share') {
    const email = values.email.trim();
    return collectFormErrors([
      {
        fieldId: 'cad-collab-email',
        label: messages.email,
        message: !email ? messages.required : EMAIL.test(email) ? null : messages.emailInvalid,
      },
    ]);
  }
  if (form === 'reply') {
    return collectFormErrors([
      {
        fieldId: values.replyFieldId,
        label: messages.reply,
        message: values.replyBody.trim() ? null : messages.required,
      },
    ]);
  }
  const entries = [
    {
      fieldId: 'cad-collab-comment',
      label: messages.comment,
      message: values.commentBody.trim() ? null : messages.required,
    },
  ];
  if (form === 'queue') {
    entries.push({
      fieldId: 'cad-collab-comment',
      label: messages.queueOffline,
      message: values.designUpdatedAt ? null : messages.queueNeedsSavedVersion,
    });
  }
  return collectFormErrors(entries);
}
