import type { CadFlatPattern, CadNestingResult } from './sheet-metal';

/** Grid nesting of identical blanks on a stock sheet (best of rotated). */
export function nestFlatPattern(
  pattern: CadFlatPattern,
  stockWidth: number,
  stockHeight: number,
  gap = 5,
): CadNestingResult {
  const fit = (w: number, h: number) => ({
    columns: Math.max(Math.floor((stockWidth + gap) / (w + gap)), 0),
    rows: Math.max(Math.floor((stockHeight + gap) / (h + gap)), 0),
  });
  const plain = fit(pattern.extents.width, pattern.extents.height);
  const turned = fit(pattern.extents.height, pattern.extents.width);
  const rotated = turned.columns * turned.rows > plain.columns * plain.rows;
  const { columns, rows } = rotated ? turned : plain;
  const w = rotated ? pattern.extents.height : pattern.extents.width;
  const h = rotated ? pattern.extents.width : pattern.extents.height;
  const positions: Array<[number, number]> = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      positions.push([column * (w + gap), row * (h + gap)]);
    }
  }
  return {
    stockWidth,
    stockHeight,
    rotated,
    columns,
    rows,
    count: columns * rows,
    utilisationPercent:
      stockWidth * stockHeight > 0
        ? (columns * rows * pattern.area * 100) / (stockWidth * stockHeight)
        : 0,
    positions,
  };
}
