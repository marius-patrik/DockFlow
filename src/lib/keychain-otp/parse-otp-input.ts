import type { OtpSecretConfig } from '../keychain-types';
import { defaultOtpConfig } from './default-otp-config';
import { isValidSecret } from './is-valid-secret';
import { normalizeSecret } from './normalize-secret';
import { parseOtpAuthUri } from './parse-otp-auth-uri';

/**
 * Accept either a full otpauth:// URI or a bare base32 secret (Bitwarden
 * stores both forms in its `totp` field).
 */
export function parseOtpInput(input: string, fallbackLabel = ''): OtpSecretConfig | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (trimmed.toLowerCase().startsWith('otpauth://')) {
    try {
      return parseOtpAuthUri(trimmed);
    } catch {
      return null;
    }
  }
  if (isValidSecret(trimmed)) {
    return defaultOtpConfig({ secret: normalizeSecret(trimmed), label: fallbackLabel });
  }
  return null;
}
