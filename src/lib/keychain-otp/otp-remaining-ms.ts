import * as OTPAuth from 'otpauth';
import type { OtpSecretConfig } from '../keychain-types';

/** Milliseconds until the TOTP code rolls over (0 for HOTP). */
export function otpRemainingMs(config: OtpSecretConfig, timestamp = Date.now()): number {
  if (config.kind !== 'totp') return 0;
  return OTPAuth.TOTP.remaining({ period: config.period, timestamp });
}
