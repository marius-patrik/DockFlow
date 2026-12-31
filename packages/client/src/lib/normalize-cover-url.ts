export function normalizeCoverUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const url = value.trim();
  if (/^https?:\/\//i.test(url) && url.length <= 2048) return url;
  if (/^data:image\/(png|jpeg|webp|gif);base64,/i.test(url) && url.length <= 2_000_000) {
    return url;
  }
  return null;
}
