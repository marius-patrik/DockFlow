export function pictureOf(value: unknown): string {
  return typeof value === 'string' &&
    /^data:image\/(png|jpeg|gif|webp|svg\+xml);/.test(value) &&
    value.length <= 2_000_000
    ? value
    : '';
}
