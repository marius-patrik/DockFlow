import { collectFormErrors } from './form-errors/collect-form-errors';
import type { FormFieldError } from './form-errors/form-error-types';

/**
 * Parental PIN validation (TODO row 71): set/verify/remove explain a
 * blank or short PIN through the shared form-error summary instead
 * of silently disabling all three submits. A 4-8 digit PIN passes.
 */
export function parentalPinErrors({
  pin,
  label,
  message,
}: {
  pin: string;
  label: string;
  message: string;
}): FormFieldError[] {
  return collectFormErrors([
    {
      fieldId: 'video-privacy-pin',
      label,
      message: /^\d{4,8}$/.test(pin) ? null : message,
    },
  ]);
}
