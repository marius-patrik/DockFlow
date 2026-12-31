/**
 * Screen-reader text for the terminal bell live region (UX §8, TODO row 43).
 * Opt-in: silent unless the user enabled `terminal.bellAnnounce`. The count
 * suffix makes the text change on every ring, so assistive tech re-announces
 * repeat bells instead of treating them as the same live-region content.
 */
export function terminalBellAnnouncement(enabled: boolean, count: number, label: string): string {
  if (!enabled || count <= 0) return '';
  return count === 1 ? label : `${label} (${count})`;
}
