export function daySeed(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}
