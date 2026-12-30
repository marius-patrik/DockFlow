import type { CadAddIn } from '../cad-types';
import { CAD_WORKSPACES } from './customisation';

export function normalizeAddIn(addIn: CadAddIn): CadAddIn {
  return {
    id: addIn.id.replace(/[^a-z0-9.-]/gi, '-').slice(0, 80) || 'add-in',
    name: addIn.name.slice(0, 120) || 'Add-in',
    version: addIn.version.slice(0, 40) || '0.1.0',
    description: addIn.description.slice(0, 500),
    enabled: addIn.enabled !== false,
    commands: (addIn.commands ?? []).slice(0, 64).map((command) => ({
      id: command.id.replace(/[^a-z0-9.-]/gi, '-').slice(0, 100),
      label: command.label.slice(0, 120),
      workspace: CAD_WORKSPACES.some((w) => w.id === command.workspace)
        ? command.workspace
        : 'design',
    })),
  };
}
