export const cleanCredential = (value: string | null | undefined, trim = true): string | null => {
  if (typeof value !== 'string') return null;
  const cleaned = trim ? value.trim() : value;
  return cleaned ? cleaned : null;
};
