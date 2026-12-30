import type { StackupEntry } from './board-setup';

export const copper = (name: string, thicknessMm = 0.035): StackupEntry => ({
  kind: 'copper',
  name,
  material: 'Copper',
  thicknessMm,
});
