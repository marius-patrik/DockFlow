import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import * as OTPAuth from 'otpauth';
import { normalizeSecret } from './normalize-secret';

export function isValidSecret(secret: string): boolean {
  try {
    OTPAuth.Secret.fromBase32(normalizeSecret(secret));
    return normalizeSecret(secret).replace(/=/g, '').length >= 16;
  } catch (error) {
    ignoreCaughtError('validate otp secret', error, 'an undecodable secret is simply not valid');
    return false;
  }
}
