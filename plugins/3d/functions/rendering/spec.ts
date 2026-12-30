import type { CompositorNodeSpec } from './compositor-catalogue';

export const spec = (
  type: string,
  category: CompositorNodeSpec['category'],
  inputs: string[],
  implemented = true,
): CompositorNodeSpec => ({ type, category, inputs, outputs: ['image', 'value'], implemented });
