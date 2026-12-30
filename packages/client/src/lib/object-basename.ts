export function objectBasename(location: string | null): string | null {
  if (!location) return null;
  const base = location.split(/[\\/]/).pop() ?? '';
  return base || null;
}
