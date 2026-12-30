export function charCodeOf(char: string): string {
  const point = char.codePointAt(0);
  return point === undefined ? '' : point.toString(16).toUpperCase().padStart(4, '0');
}
