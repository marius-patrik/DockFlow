export function formatChecksumLine(sha256: string, name: string): string {
  return `${sha256}  ${name}`;
}
