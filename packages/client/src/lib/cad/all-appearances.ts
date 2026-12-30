import type { CadAppearance, CadDesign } from '../cad-types';
import { APPEARANCE_LIBRARY } from './materials';

export function allAppearances(design: CadDesign): CadAppearance[] {
  return [...APPEARANCE_LIBRARY, ...(design.customAppearances ?? [])];
}
