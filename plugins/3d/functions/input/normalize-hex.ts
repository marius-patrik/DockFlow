export const normalizeHex = (value: unknown): string => {
  if (typeof value !== 'string') return '';
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  return match ? `#${(match[1] ?? '').toLowerCase()}` : '';
};
