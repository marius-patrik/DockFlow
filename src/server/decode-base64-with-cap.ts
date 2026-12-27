import { PayloadTooLargeError } from './read-body-with-cap';

/**
 * Decode a base64 upload with the cap checked BEFORE allocating the
 * decoded buffer: encoded length alone bounds decoded size
 * (decoded ≤ encoded × 3/4), so an over-cap payload is refused from
 * its string length, and the exact decoded length is verified after.
 */
export function decodeBase64WithCap(dataBase64: string, maxBytes: number): Buffer {
  // Allow data-URL prefix and whitespace, which Buffer.from tolerates.
  const encoded = dataBase64.replace(/^data:[^,]*,/, '').replace(/\s/g, '');
  if (Math.floor((encoded.length * 3) / 4) > maxBytes) {
    throw new PayloadTooLargeError(maxBytes);
  }
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length > maxBytes) throw new PayloadTooLargeError(maxBytes);
  return bytes;
}
