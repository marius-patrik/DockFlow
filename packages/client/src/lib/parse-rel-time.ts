export function parseRelTime(value: string | null): number | null {
  if (!value) return null;
  const parts = value.trim().split(':').map(Number);
  if (parts.length !== 3 || !parts.every(Number.isFinite)) return null;
  return (parts[0] ?? 0) * 3600 + (parts[1] ?? 0) * 60 + (parts[2] ?? 0);
}
