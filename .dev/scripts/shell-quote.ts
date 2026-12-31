/** Single-quote a value for a POSIX shell command / postgresql.conf. */
export function shellQuote(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}
