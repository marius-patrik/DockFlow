import type { LabelSize } from './mailings';

export function labelSheet(
  label: LabelSize,
  addresses: string[],
  options: { single?: { row: number; column: number } } = {},
): string[][] {
  const grid = Array.from({ length: label.rows }, () => Array<string>(label.columns).fill(''));
  if (options.single) {
    const { row, column } = options.single;
    if (grid[row - 1]) grid[row - 1]![column - 1] = addresses[0] ?? '';
    return grid;
  }
  addresses.slice(0, label.rows * label.columns).forEach((address, i) => {
    const row = Math.floor(i / label.columns);
    if (grid[row]) grid[row][i % label.columns] = address;
  });
  return grid;
}
