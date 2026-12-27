import * as OTPAuth from 'otpauth';
import type { OtpSecretConfig } from '../keychain-types';
import { toOtpAuth } from './to-otp-auth';

/** Current code. For HOTP this uses (but does not advance) the counter. */
export function otpCode(config: OtpSecretConfig, timestamp = Date.now()): string {
  const otp = toOtpAuth(config);
  return otp instanceof OTPAuth.TOTP ? otp.generate({ timestamp }) : otp.generate();
}
