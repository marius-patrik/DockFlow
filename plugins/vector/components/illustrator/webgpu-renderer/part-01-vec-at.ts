import type { Vec } from '@/lib/illustrator/model';
import { at } from './part-01-at';

export const vecAt = (values: readonly Vec[], index: number): Vec =>
  at(values, index, { x: 0, y: 0 });
