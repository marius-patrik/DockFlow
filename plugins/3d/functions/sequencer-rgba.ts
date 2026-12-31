import { arr } from './sequencer-arr';
import { clamp } from './sequencer-clamp';

export const rgba = (
  value: unknown,
  fallback: [number, number, number, number],
): [number, number, number, number] => {
  const a = arr(value);
  return [0, 1, 2, 3].map((i) => clamp(a[i], 0, 1, fallback[i] ?? 0)) as [
    number,
    number,
    number,
    number,
  ];
};
