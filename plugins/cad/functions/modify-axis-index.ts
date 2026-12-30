import type { CadAxis } from '../cad-types';

export const axisIndex = (axis: CadAxis): 0 | 1 | 2 => (axis === 'x' ? 0 : axis === 'y' ? 1 : 2);
