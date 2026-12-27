import * as OTPAuth from 'otpauth';
import type { OtpSecretConfig } from '../keychain-types';
import { defaultOtpConfig } from './default-otp-config';

/** Parse an otpauth:// URI (from a QR code, import file, or paste). */
export function parseOtpAuthUri(uri: string): OtpSecretConfig {
  const parsed = OTPAuth.URI.parse(uri.trim());
  const algorithm = (parsed.algorithm || 'SHA1').toUpperCase();
  return defaultOtpConfig({
    kind: parsed instanceof OTPAuth.HOTP ? 'hotp' : 'totp',
    secret: parsed.secret.base32,
    issuer: parsed.issuer ?? '',
    label: parsed.label ?? '',
    algorithm: algorithm === 'SHA256' || algorithm === 'SHA512' ? algorithm : 'SHA1',
    digits: parsed.digits || 6,
    period: parsed instanceof OTPAuth.TOTP ? parsed.period || 30 : 30,
    counter: parsed instanceof OTPAuth.HOTP ? parsed.counter || 0 : 0,
  });
}
