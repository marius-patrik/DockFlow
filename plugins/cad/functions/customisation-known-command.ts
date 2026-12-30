import type { CadAddIn } from '../cad-types';
import { CAD_COMMANDS } from './customisation';

export const knownCommand = (id: string, addIns: CadAddIn[] = []) =>
  CAD_COMMANDS.some((c) => c.id === id) ||
  addIns.some((a) => a.enabled && a.commands.some((c) => c.id === id));
