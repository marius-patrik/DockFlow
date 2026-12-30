/** Glob match for net-class patterns: `*` any run, `?` one char, case-insensitive. */
export function netPatternMatches(pattern: string, net: string): boolean {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`^${escaped.replace(/\*/g, '.*').replace(/\?/g, '.')}$`, 'i');
  return regex.test(net);
}
