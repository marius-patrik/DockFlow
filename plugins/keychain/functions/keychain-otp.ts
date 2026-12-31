/**
 * One-time passwords (RFC 4226 HOTP / RFC 6238 TOTP) via `otpauth`,
 * QR enrolment rendering via `qrcode`, and QR scanning via `jsqr`
 * (uploaded image, or camera when available). One function per file in
 * `keychain-otp/`; this barrel re-exports the same public API.
 */
export { buildOtpAuthUri } from './keychain-otp/build-otp-auth-uri';
export { decodeQrFromImageFile } from './keychain-otp/decode-qr-from-image-file';
export { defaultOtpConfig } from './keychain-otp/default-otp-config';
export { formatOtpCode } from './keychain-otp/format-otp-code';
export { isValidSecret } from './keychain-otp/is-valid-secret';
export { normalizeSecret } from './keychain-otp/normalize-secret';
export { otpCode } from './keychain-otp/otp-code';
export { otpQrDataUrl } from './keychain-otp/otp-qr-data-url';
export { otpRemainingMs } from './keychain-otp/otp-remaining-ms';
export { parseOtpAuthUri } from './keychain-otp/parse-otp-auth-uri';
export { parseOtpInput } from './keychain-otp/parse-otp-input';
export { startQrCameraScan } from './keychain-otp/start-qr-camera-scan';
export { type OtpCodeVerdict, verifyOtpCode } from './keychain-otp/verify-otp-code';
