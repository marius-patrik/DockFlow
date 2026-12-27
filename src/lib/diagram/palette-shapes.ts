import type { ShapeKind } from './types';

export const PALETTE_SHAPES: Array<{ shape: ShapeKind; label: string; defaultLabel: string }> = [
  { shape: 'rect', label: 'Rectangle', defaultLabel: 'Node' },
  { shape: 'rounded', label: 'Rounded', defaultLabel: 'Node' },
  { shape: 'diamond', label: 'Diamond', defaultLabel: 'Decision?' },
  { shape: 'circle', label: 'Circle', defaultLabel: 'Node' },
  { shape: 'parallelogram', label: 'Parallelogram', defaultLabel: 'Input / output' },
  { shape: 'database', label: 'Database', defaultLabel: 'Database' },
  { shape: 'actor', label: 'Actor', defaultLabel: 'User' },
  { shape: 'note', label: 'Note', defaultLabel: 'Note' },
  { shape: 'group', label: 'Group', defaultLabel: 'Group' },
];
