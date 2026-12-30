import { arr } from './sequencer-arr';

export const strList = (value: unknown, max = 512): string[] =>
  [
    ...new Set(
      arr(value)
        .filter((v): v is string => typeof v === 'string')
        .map((v) => v.slice(0, 100)),
    ),
  ].slice(0, max);
