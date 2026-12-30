import type { CadDesign } from '../cad-types';
import { CAD_COMMANDS } from './customisation';
import { defaultCustomisation } from './default-customisation';
import { normalizeCustomisation } from './normalize-customisation';
import { RADIAL_DIRECTIONS } from './viewport-interaction';

export function markingMenu(
  design: CadDesign,
  context: string,
): Array<{ direction: (typeof RADIAL_DIRECTIONS)[number]; commandId: string; label: string }> {
  const customisation = design.customisation
    ? normalizeCustomisation(design.customisation)
    : defaultCustomisation();
  const ids =
    customisation.markingMenus[context] ??
    customisation.markingMenus['body'] ??
    customisation.shortcutBar;
  return ids.slice(0, 8).map((commandId, i) => ({
    direction: RADIAL_DIRECTIONS[i] as (typeof RADIAL_DIRECTIONS)[number],
    commandId,
    label: CAD_COMMANDS.find((command) => command.id === commandId)?.label ?? commandId,
  }));
}
