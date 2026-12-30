/**
 * Next row for issue/PR triage keys: j/ArrowDown and k/ArrowUp move
 * one row (clamped, no wrap — triage ends are real), Home/End jump.
 * Returns null for keys triage does not own.
 */
export function nextTriageIndex(current: number, count: number, key: string): number | null {
  if (count <= 0) return null;
  const clamped = Math.min(Math.max(current, 0), count - 1);
  switch (key) {
    case 'j':
    case 'ArrowDown':
      return Math.min(clamped + 1, count - 1);
    case 'k':
    case 'ArrowUp':
      return Math.max(clamped - 1, 0);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}
