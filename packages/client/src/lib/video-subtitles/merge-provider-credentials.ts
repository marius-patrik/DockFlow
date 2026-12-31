import { cleanCredential } from './clean-credential';
import { normalizeProviderCredentials } from './normalize-provider-credentials';
import type { ProviderCredentials } from './part-02';

/**
 * Merge a settings patch into saved credentials: `undefined` keeps the
 * saved value, an empty string clears that field, anything else sets it.
 * Lets the panel update one field without re-typing (or ever receiving)
 * the others.
 */
export function mergeProviderCredentials(
  existing: Partial<ProviderCredentials> | null | undefined,
  patch: Partial<Record<keyof ProviderCredentials, string | undefined>>,
): ProviderCredentials {
  const base = normalizeProviderCredentials(existing);
  const next = { ...base };
  for (const field of ['apiKey', 'username', 'password'] as const) {
    const value = patch[field];
    if (value === undefined) continue;
    next[field] = cleanCredential(value, field !== 'password');
  }
  return next;
}
