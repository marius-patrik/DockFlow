export function itunesLocation(raw: string | undefined): string | null {
  if (!raw) return null;
  if (!raw.startsWith('file://')) return raw;
  try {
    return decodeURIComponent(new URL(raw).pathname);
  } catch {
    return raw.replace(/^file:\/\//, '');
  }
}
