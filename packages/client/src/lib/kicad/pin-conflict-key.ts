export function pinConflictKey(a: string, b: string): string {
  return [a, b].sort().join('|');
}
