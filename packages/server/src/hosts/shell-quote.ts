/** Single-quote a value for a remote POSIX shell command template. */
export function shellQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}
