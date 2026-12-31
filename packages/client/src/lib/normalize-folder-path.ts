/** Nested folder path: `Rock / Slovak ` -> `Rock/Slovak`, capped depth. */
export function normalizeFolderPath(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .split('/')
    .map((segment) => segment.trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 6)
    .join('/');
}
