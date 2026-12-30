import { SECRET_ERROR_KEYS } from './codespaces-copilot';

/** Localise the shared secret-name validation message for display. */
export function codespaceSecretErrorLabel(t: (key: string) => string, error: string): string {
  const match = SECRET_ERROR_KEYS.find(([needle]) => error.includes(needle));
  return match ? t(`repository.codespaces.${match[1]}`) : error;
}
