import { arr } from './sequencer-arr';
import { clamp } from './sequencer-clamp';
import { int } from './sequencer-int';
import { obj } from './sequencer-obj';

export const keys = (value: unknown, valueKey: 'value' | 'sourceFrame') =>
  arr(value)
    .slice(0, 512)
    .map((entry) => {
      const k = obj(entry);
      return {
        frame: int(k.frame, -100000, 1000000, 1),
        [valueKey]: clamp(k[valueKey], -100000, 1000000, 0),
      };
    })
    .sort((a, b) => a.frame - b.frame);
