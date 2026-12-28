import { collectFormErrors } from './form-errors/collect-form-errors';
import type { FormFieldError } from './form-errors/form-error-types';

/**
 * Provider credentials validation: any one of API key, username or
 * password saves (partial updates keep the rest), so the error
 * names the group and focuses its first field instead of silently
 * disabling save while all three are blank.
 */
export function subtitleProviderErrors({
  apiKey,
  username,
  password,
}: {
  apiKey: string;
  username: string;
  password: string;
}): FormFieldError[] {
  const message =
    apiKey.trim() || username.trim() || password
      ? null
      : 'Enter at least one of API key, username or password.';
  return collectFormErrors([
    { fieldId: 'video-subtitle-provider-key', label: 'Provider credentials', message },
  ]);
}
