/**
 * Daily rotation seed for low-stakes personality copy (UX §4):
 * whole days since the epoch in local time, so the line changes at
 * local midnight rather than UTC.
 */
export function personalityDay(now: Date = new Date()): number {
  return Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);
}
