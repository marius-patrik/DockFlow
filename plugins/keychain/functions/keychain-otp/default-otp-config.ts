import type { OtpSecretConfig } from '../keychain-types';

export function defaultOtpConfig(partial: Partial<OtpSecretConfig> = {}): OtpSecretConfig {
  return {
    kind: 'totp',
    secret: '',
    issuer: '',
    label: '',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    counter: 0,
    ...partial,
  };
}
