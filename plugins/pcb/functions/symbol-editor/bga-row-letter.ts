/** JEDEC BGA row letters skip I, O, Q, S, X, Z. */
export function bgaRowLetter(row: number): string {
  const letters = 'ABCDEFGHJKLMNPRTUVWY';
  if (row < letters.length) return letters[row] as string;
  return `${bgaRowLetter(Math.floor(row / letters.length) - 1)}${letters[row % letters.length]}`;
}
