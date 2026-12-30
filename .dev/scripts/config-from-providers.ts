import type { PasskeyConfig } from '../../packages/server/src/resolve-passkey-config';
import type { AuthProviders } from './passkey-verify';

export function configFromProviders(providers: AuthProviders): PasskeyConfig | undefined {
  if (!providers.passkey || providers.passkeyOrigins.length === 0) return undefined;
  const rpId = new URL(providers.passkeyOrigins[0] as string).hostname;
  return { rpId, origins: providers.passkeyOrigins, source: 'derived' };
}
