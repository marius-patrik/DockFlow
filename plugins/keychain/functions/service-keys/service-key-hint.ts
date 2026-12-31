/** Display hint for a saved key: recognisable, never usable. */
export function serviceKeyHint(value: string): string {
  return `••••${value.slice(-4)}`;
}
