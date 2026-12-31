import { visualDiff } from './visual-diff';

export function plateDiff(a: Record<string, number[]>, b: Record<string, number[]>, tolerance = 0) {
  const plates = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  const perPlate = plates.map((plate) => ({
    plate,
    ...visualDiff(
      (a[plate] ?? []).flatMap((v) => [v, v, v, 255]),
      (b[plate] ?? []).flatMap((v) => [v, v, v, 255]),
      tolerance,
    ),
  }));
  return { plates: perPlate, identical: perPlate.every((p) => p.identical) };
}
