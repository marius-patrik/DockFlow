export function fileNameOf(src: unknown): string {
  if (typeof src !== 'string' || src.startsWith('data:')) return '';
  const clean = src.split(/[?#]/)[0] ?? '';
  return clean.split('/').pop() ?? '';
}
