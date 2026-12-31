import { allAppearances } from './all-appearances';
import type { CadAppearance, CadDesign } from './cad-types';

export function findAppearance(
  design: CadDesign,
  appearanceId: string | undefined,
): CadAppearance | null {
  if (!appearanceId) return null;
  return allAppearances(design).find((entry) => entry.id === appearanceId) ?? null;
}
