/**
 * Booklet (saddle-stitch) side order for one signature: sides are
 * [last, first], [second, second-last], … padded with blanks (0)
 * to a multiple of 4. Returns sides of two page numbers each.
 */
export function bookletSides(pages: number[]): Array<[number, number]> {
  const padded = [...pages];
  while (padded.length % 4 !== 0) padded.push(0);
  const sides: Array<[number, number]> = [];
  let low = 0;
  let high = padded.length - 1;
  while (low < high) {
    sides.push([padded[high] ?? 0, padded[low] ?? 0]);
    sides.push([padded[low + 1] ?? 0, padded[high - 1] ?? 0]);
    low += 2;
    high -= 2;
  }
  return sides;
}
