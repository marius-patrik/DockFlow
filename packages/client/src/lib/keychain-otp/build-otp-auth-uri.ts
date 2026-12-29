import type { OtpSecretConfig } from '../keychain-types';
import { toOtpAuth } from './to-otp-auth';

export function buildOtpAuthUri(config: OtpSecretConfig): string {
  return toOtpAuth(config).toString();
}
