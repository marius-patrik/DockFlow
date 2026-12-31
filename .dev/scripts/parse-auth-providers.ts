import type { AuthProviders } from './passkey-verify';

/** tRPC query envelope, with or without a transformer wrapper. */
export function parseAuthProviders(payload: unknown): AuthProviders {
  const data = (payload as { result?: { data?: unknown } })?.result?.data;
  const providers = (
    data && typeof data === 'object' && 'json' in data ? (data as { json: unknown }).json : data
  ) as Partial<AuthProviders> | undefined;
  if (!providers || typeof providers.passkey !== 'boolean') {
    throw new Error('authProviders response carries no passkey flag');
  }
  return {
    passkey: providers.passkey,
    passkeyOrigins: Array.isArray(providers.passkeyOrigins)
      ? providers.passkeyOrigins.filter((origin): origin is string => typeof origin === 'string')
      : [],
  };
}
