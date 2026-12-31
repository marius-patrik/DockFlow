/** Tauri wraps minisign files in one base64 blob; raw text passes through. */
export function unwrapMinisignFile(input: string, what: string): string[] {
  const trimmed = input.trim();
  const text = trimmed.includes('untrusted comment')
    ? trimmed
    : Buffer.from(trimmed, 'base64').toString('utf8').trim();
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  if (!lines[0]?.startsWith('untrusted comment:') || !lines[1]) {
    throw new Error(`${what} is not a minisign file (missing untrusted comment / payload)`);
  }
  return lines;
}
