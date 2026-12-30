export const warningThreshold = (value: number | undefined): number => {
  const threshold = value ?? 90;
  if (!Number.isFinite(threshold) || threshold <= 0 || threshold > 100)
    throw new RangeError('warningPercent must be in (0, 100]');
  return threshold;
};
