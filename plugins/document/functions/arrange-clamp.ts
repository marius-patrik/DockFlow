export const clamp = (value: unknown, min: number, max: number, fallback: number) => {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, Math.round(num * 1000) / 1000));
};
