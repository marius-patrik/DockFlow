/** Preserve a leading ^/~ range prefix when bumping a version spec. */
export function withPrefix(spec: string, version: string): string {
  const prefix = spec.startsWith('^') || spec.startsWith('~') ? spec[0] : '';
  return `${prefix}${version}`;
}
