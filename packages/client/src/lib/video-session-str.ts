export function str(value: unknown, max = 4096): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}
