/** Validate a share comment body; returns the trimmed body or null. */
export function normalizeComment(value: string): string | null {
  const body = value.trim().replace(/\s+\n/g, '\n');
  if (!body || body.length > 500) return null;
  return body;
}
