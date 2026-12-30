export const slugId = (value: unknown, fallback: string): string => {
  const raw = typeof value === 'string' ? value : '';
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return slug || fallback;
};
