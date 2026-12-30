import type { CadAppearance } from '../cad-types';

export const appearance = (
  id: string,
  name: string,
  category: string,
  color: string,
  roughness: number,
  metalness: number,
  reflectivity: number,
  extra: Partial<CadAppearance> = {},
): CadAppearance => ({ id, name, category, color, roughness, metalness, reflectivity, ...extra });
