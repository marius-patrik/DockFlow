export function etagFor(sizeBytes: number, mtimeMs: number): string {
  return `"${sizeBytes.toString(16)}-${Math.round(mtimeMs).toString(16)}"`;
}
