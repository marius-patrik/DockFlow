import type { CadDesign } from '../cad-types';

export function requireComponent(design: CadDesign, componentId: string) {
  const instance = (design.components ?? []).find((entry) => entry.id === componentId);
  if (!instance) throw new Error(`unknown CAD component ${componentId}`);
  return instance;
}
