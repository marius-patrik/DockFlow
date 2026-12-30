import type { CadAppearance, CadDesign } from '../cad-types';
import { allAppearances } from './all-appearances';

export function findAppearance(
  design: CadDesign,
  appearanceId: string | undefined,
): CadAppearance | null {
  if (!appearanceId) return null;
  return allAppearances(design).find((entry) => entry.id === appearanceId) ?? null;
}
