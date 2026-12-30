import { bindingLabel } from '@/lib/binding-label';

export const shortcutLabel = (commandId: string) => bindingLabel(commandId) || undefined;
