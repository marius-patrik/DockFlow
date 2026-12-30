import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import type { FormFieldError } from '@dockflow/lib/form-errors/form-error-types';

/** Deploy key needs a title and a plausible SSH key (20+ chars). */
export function validateDeployKey({
  title,
  key,
  titleLabel,
  keyLabel,
  requiredMessage,
  keyTooShortMessage,
}: {
  title: string;
  key: string;
  titleLabel: string;
  keyLabel: string;
  requiredMessage: string;
  keyTooShortMessage: string;
}): FormFieldError[] {
  return collectFormErrors([
    {
      fieldId: 'deploy-key-title',
      label: titleLabel,
      message: title.trim() ? null : requiredMessage,
    },
    {
      fieldId: 'deploy-key-key',
      label: keyLabel,
      message: !key.trim() ? requiredMessage : key.trim().length < 20 ? keyTooShortMessage : null,
    },
  ]);
}
