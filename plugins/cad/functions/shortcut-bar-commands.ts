import type { CadDesign } from '../cad-types';
import { CAD_COMMANDS } from './customisation';
import { defaultCustomisation } from './default-customisation';
import { normalizeCustomisation } from './normalize-customisation';

export function shortcutBarCommands(
  design: CadDesign,
): Array<{ commandId: string; label: string; workspace: string }> {
  const customisation = design.customisation
    ? normalizeCustomisation(design.customisation)
    : defaultCustomisation();
  return customisation.shortcutBar.map((commandId) => {
    const command = CAD_COMMANDS.find((entry) => entry.id === commandId);
    return {
      commandId,
      label: command?.label ?? commandId,
      workspace: command?.workspace ?? 'design',
    };
  });
}
