/** Normalize a typed secret: strip spaces/dashes, uppercase, pad base32. */
export function normalizeSecret(secret: string): string {
  const cleaned = secret.replace(/[\s-]/g, '').toUpperCase();
  return cleaned.padEnd(Math.ceil(cleaned.length / 8) * 8, '=');
}
