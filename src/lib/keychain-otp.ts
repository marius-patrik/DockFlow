import jsQR from 'jsqr';
import * as OTPAuth from 'otpauth';
import QRCode from 'qrcode';
import type { OtpSecretConfig } from './keychain-types';

/**
 * One-time passwords (RFC 4226 HOTP / RFC 6238 TOTP) via `otpauth`,
 * QR enrolment rendering via `qrcode`, and QR scanning via `jsqr`
 * (uploaded image, or camera when available).
 */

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

/** Normalize a typed secret: strip spaces/dashes, uppercase, pad base32. */
export function normalizeSecret(secret: string): string {
  const cleaned = secret.replace(/[\s-]/g, '').toUpperCase();
  return cleaned.padEnd(Math.ceil(cleaned.length / 8) * 8, '=');
}

export function isValidSecret(secret: string): boolean {
  try {
    OTPAuth.Secret.fromBase32(normalizeSecret(secret));
    return normalizeSecret(secret).replace(/=/g, '').length >= 16;
  } catch {
    return false;
  }
}

function toOtpAuth(config: OtpSecretConfig): OTPAuth.TOTP | OTPAuth.HOTP {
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

/** Current code. For HOTP this uses (but does not advance) the counter. */
export function otpCode(config: OtpSecretConfig, timestamp = Date.now()): string {
  const otp = toOtpAuth(config);
  return otp instanceof OTPAuth.TOTP ? otp.generate({ timestamp }) : otp.generate();
}

/** Milliseconds until the TOTP code rolls over (0 for HOTP). */
export function otpRemainingMs(config: OtpSecretConfig, timestamp = Date.now()): number {
  if (config.kind !== 'totp') return 0;
  return OTPAuth.TOTP.remaining({ period: config.period, timestamp });
}

/** Group a code for display: "123 456" / "1234 5678". */
export function formatOtpCode(code: string): string {
  const half = Math.ceil(code.length / 2);
  return `${code.slice(0, half)} ${code.slice(half)}`;
}

export function buildOtpAuthUri(config: OtpSecretConfig): string {
  return toOtpAuth(config).toString();
}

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

/** Render an otpauth URI as a QR code data URL for enrolment export. */
export async function otpQrDataUrl(config: OtpSecretConfig): Promise<string> {
  return QRCode.toDataURL(buildOtpAuthUri(config), { width: 240, margin: 1 });
}

function decodeQrFromImageData(imageData: ImageData): string | null {
  const result = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'attemptBoth',
  });
  return result?.data ?? null;
}

/** Decode a QR code from an uploaded image file; returns its text. */
export async function decodeQrFromImageFile(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(bitmap, 0, 0);
    return decodeQrFromImageData(context.getImageData(0, 0, canvas.width, canvas.height));
  } finally {
    bitmap.close();
  }
}

/**
 * Scan QR codes from the camera into `video`. Calls `onResult` with the
 * decoded text once, then stops. Returns a stop function. Throws when
 * the camera is unavailable / permission is denied.
 */
export async function startQrCameraScan(
  video: HTMLVideoElement,
  onResult: (text: string) => void,
): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'environment' },
    audio: false,
  });
  video.srcObject = stream;
  await video.play();
  const canvas = document.createElement('canvas');
  let stopped = false;
  let frame = 0;
  const stop = () => {
    stopped = true;
    cancelAnimationFrame(frame);
    for (const track of stream.getTracks()) track.stop();
    video.srcObject = null;
  };
  const tick = () => {
    if (stopped) return;
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (context) {
        context.drawImage(video, 0, 0);
        const text = decodeQrFromImageData(context.getImageData(0, 0, canvas.width, canvas.height));
        if (text) {
          stop();
          onResult(text);
          return;
        }
      }
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return stop;
}
