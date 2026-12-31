import { normalizeProviderCredentials } from './normalize-provider-credentials';
import type {
  ProviderConfigStatus,
  ProviderCredentialSource,
  ProviderCredentials,
} from './part-02';

/**
 * Resolve the account's own provider credentials. The key and account
 * login belong to the account (its Keychain service key, encrypted per
 * user); there is no server-environment credential, so one account's
 * key or quota is never spent by another. No key is hardcoded.
 */
export function resolveProviderCredentials(
  user: Partial<ProviderCredentials> | null | undefined,
): ProviderCredentials & { status: ProviderConfigStatus } {
  const own = normalizeProviderCredentials(user);
  const { apiKey, username, password } = own;
  const accountSource: ProviderCredentialSource = username && password ? 'user' : null;
  return {
    apiKey,
    username,
    password,
    status: {
      searchConfigured: apiKey !== null,
      downloadConfigured: apiKey !== null && username !== null && password !== null,
      apiKeySource: apiKey ? 'user' : null,
      accountSource,
      userConfigured: Boolean(own.apiKey || own.username || own.password),
    },
  };
}
