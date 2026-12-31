export const num = (v: string | undefined, fallback = 0) => {
  const n = Number.parseFloat(v ?? '');
  return Number.isFinite(n) ? n : fallback;
};
