import type { Quantity } from './evaluate-cad-expression';

export const plain = (value: number): Quantity => ({ value, length: 0, angle: 0 });
