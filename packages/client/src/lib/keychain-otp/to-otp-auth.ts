import * as OTPAuth from 'otpauth';
import type { OtpSecretConfig } from '../keychain-types';
import { normalizeSecret } from './normalize-secret';

export function toOtpAuth(config: OtpSecretConfig): OTPAuth.TOTP | OTPAuth.HOTP {
  const secret = OTPAuth.Secret.fromBase32(normalizeSecret(config.secret));
  const common = {
    issuer: config.issuer || undefined,
    label: config.label || undefined,
    secret,
    algorithm: config.algorithm,
    digits: config.digits,
  };
  return config.kind === 'hotp'
    ? new OTPAuth.HOTP({ ...common, counter: config.counter })
    : new OTPAuth.TOTP({ ...common, period: config.period });
}
