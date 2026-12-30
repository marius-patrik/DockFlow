/** Tab-size cycle for the indentation status item click. */
export function nextTabSize(current: number): number {
  const sizes = [2, 4, 8];
  const index = sizes.indexOf(current);
  return sizes[(index + 1) % sizes.length] ?? 2;
}
