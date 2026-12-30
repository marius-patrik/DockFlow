import { apply3mfTransform } from './apply3mf-transform';

export function compose3mfTransform(
  outer: number[] | null,
  inner: number[] | null,
): number[] | null {
  if (!outer) return inner;
  if (!inner) return outer;
  const basis = (column: number): [number, number, number] => [
    inner[column * 3] ?? 0,
    inner[column * 3 + 1] ?? 0,
    inner[column * 3 + 2] ?? 0,
  ];
  const columns = [0, 1, 2].map((column) => apply3mfTransform(basis(column), outer));
  const origin = apply3mfTransform([inner[9] ?? 0, inner[10] ?? 0, inner[11] ?? 0], outer);
  const flat: number[] = [];
  for (const column of columns) {
    const base = apply3mfTransform([0, 0, 0], outer);
    flat.push(column[0] - base[0], column[1] - base[1], column[2] - base[2]);
  }
  return [...flat, origin[0], origin[1], origin[2]];
}
