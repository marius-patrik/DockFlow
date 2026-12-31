import { cleanCredential } from './clean-credential';
import type { ProviderCredentials } from './part-02';

export function normalizeProviderCredentials(
  input: Partial<ProviderCredentials> | null | undefined,
): ProviderCredentials {
  return {
    apiKey: cleanCredential(input?.apiKey),
    username: cleanCredential(input?.username),
    password: cleanCredential(input?.password, false),
  };
}
