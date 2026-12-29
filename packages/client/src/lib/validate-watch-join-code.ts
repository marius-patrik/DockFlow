import { collectFormErrors } from './form-errors/collect-form-errors';
import type { FormFieldError } from './form-errors/form-error-types';

/** Watch-room join code validation: a code of at least 4 characters
 * submits; blank and short codes explain themselves on submit
 * instead of sitting on a silently disabled Join button. */
export function validateWatchJoinCode(
  value: string,
  messages: { label: string; required: string; tooShort: string },
): FormFieldError[] {
  const code = value.trim();
  return collectFormErrors([
    {
      fieldId: 'video-watch-join-code',
      label: messages.label,
      message: code.length === 0 ? messages.required : code.length < 4 ? messages.tooShort : null,
    },
  ]);
}
