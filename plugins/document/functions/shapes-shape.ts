import type { ShapeCategory, ShapeDefinition } from './shapes';

export const shape = (
  id: string,
  category: ShapeCategory,
  path: string,
  open = false,
): ShapeDefinition => ({ id, category, path, ...(open ? { open } : {}) });
