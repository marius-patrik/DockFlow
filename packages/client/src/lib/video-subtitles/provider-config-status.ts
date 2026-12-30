import type { ProviderConfigStatus, ProviderCredentials } from './part-02';
import { resolveProviderCredentials } from './resolve-provider-credentials';

/** Status-only view: safe to return to the client, carries no secret. */
export function providerConfigStatus(
  user: Partial<ProviderCredentials> | null | undefined,
): ProviderConfigStatus {
  return resolveProviderCredentials(user).status;
}
