export function adjustDecimals(pattern: string, delta: number): string {
  const match = /0\.(0+)/.exec(pattern);
  if (match) {
    const decimals = Math.max(0, Math.min(30, (match[1] as string).length + delta));
    const replacement = decimals === 0 ? '0' : `0.${'0'.repeat(decimals)}`;
    return pattern.replace(match[0], replacement);
  }
  if (delta > 0 && /(^|[^0-9])0([^0-9]|$)/.test(pattern)) {
    return pattern.replace(/(^|[^0-9])0([^0-9]|$)/, `$10.${'0'.repeat(delta)}$2`);
  }
  return pattern;
}
