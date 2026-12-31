export function stampMs(minutes: string, seconds: string, fraction?: string): number {
  const frac = fraction ? Number(fraction.padEnd(3, '0')) : 0;
  return Number(minutes) * 60_000 + Number(seconds) * 1000 + frac;
}
