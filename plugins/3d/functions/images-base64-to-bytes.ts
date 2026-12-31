import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export function base64ToBytes(value: string): Uint8Array | null {
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch (error) {
    ignoreCaughtError('decode base64 image', error, 'invalid base64 reads as no image bytes');
    return null;
  }
}
