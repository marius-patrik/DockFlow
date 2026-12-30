import type { ShapeKind } from '../../functions/diagram-model';

export const SHAPE_OPTIONS: Array<{ value: ShapeKind; label: string }> = [
  { value: 'rect', label: 'Rectangle' },
  { value: 'rounded', label: 'Rounded' },
  { value: 'stadium', label: 'Stadium' },
  { value: 'diamond', label: 'Diamond' },
  { value: 'circle', label: 'Circle' },
  { value: 'parallelogram', label: 'Parallelogram' },
  { value: 'parallelogram-alt', label: 'Parallelogram (alt)' },
  { value: 'trapezoid', label: 'Trapezoid' },
  { value: 'database', label: 'Database' },
  { value: 'subroutine', label: 'Subroutine' },
  { value: 'hexagon', label: 'Hexagon' },
  { value: 'asymmetric', label: 'Flag' },
  { value: 'actor', label: 'Actor' },
  { value: 'note', label: 'Note' },
  { value: 'group', label: 'Group' },
];
export { Palette } from './diagram-palette.';
