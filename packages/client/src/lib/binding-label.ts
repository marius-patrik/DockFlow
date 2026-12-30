import { bindingFor } from './binding-for';
import { formatBinding } from './format-binding';

/** Human label, e.g. `mod+shift+z` -> `⇧⌘Z` (mac) / `Ctrl+Shift+Z`. */
export function bindingLabel(commandId: string): string {
  const binding = bindingFor(commandId);
  return binding ? formatBinding(binding) : '';
}
