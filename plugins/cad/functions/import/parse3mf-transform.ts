export function parse3mfTransform(raw: string | undefined): number[] | null {
  if (!raw) return null;
  const values = raw.trim().split(/\s+/).map(Number);
  return values.length === 12 && values.every(Number.isFinite) ? values : null;
}
