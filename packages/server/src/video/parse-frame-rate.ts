export function parseFrameRate(value: string | undefined): number | null {
  if (!value) return null;
  const [num, den] = value.split('/').map(Number);
  if (!num || !Number.isFinite(num)) return null;
  const fps = den && Number.isFinite(den) && den !== 0 ? num / den : num;
  return fps > 0 && fps <= 240 ? Math.round(fps * 1000) / 1000 : null;
}
