export function parseCellReference(reference: string): { row: number; col: number } | null {
  const match = /^([A-Z]+)([0-9]+)$/i.exec(reference.trim());
  if (!match) return null;
  let col = 0;
  for (const char of match[1]!.toUpperCase()) col = col * 26 + (char.charCodeAt(0) - 64);
  return { row: Number(match[2]) - 1, col: col - 1 };
}
