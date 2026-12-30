import { bindingLabel } from '@/lib/keybindings';

export const shortcutLabel = (commandId: string) => bindingLabel(commandId) || undefined;
