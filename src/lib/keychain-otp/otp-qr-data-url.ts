import QRCode from 'qrcode';
import type { OtpSecretConfig } from '../keychain-types';
import { buildOtpAuthUri } from './build-otp-auth-uri';

/** Render an otpauth URI as a QR code data URL for enrolment export. */
export async function otpQrDataUrl(config: OtpSecretConfig): Promise<string> {
  return QRCode.toDataURL(buildOtpAuthUri(config), { width: 240, margin: 1 });
}
