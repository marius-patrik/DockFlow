import type { CadAppearance, CadDesign } from '../cad-types';
import { findAppearance } from './find-appearance';
import { DEFAULT_APPEARANCE } from './materials';

export function copyAppearanceToCustom(
  design: CadDesign,
  appearanceId: string,
  newId: string,
  name?: string | undefined,
): CadDesign {
  const source = findAppearance(design, appearanceId) ?? DEFAULT_APPEARANCE;
  const copy: CadAppearance = {
    ...source,
    id: newId,
    name: name?.trim() || `${source.name} (custom)`,
    custom: true,
    texture: source.texture ? { ...source.texture } : undefined,
  };
  return {
    ...design,
    customAppearances: [...(design.customAppearances ?? []), copy],
    bodyAppearanceId: newId,
    appearanceFollowsMaterial: false,
  };
}
