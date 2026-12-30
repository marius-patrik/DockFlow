import { formatWindowTitle } from '@dockflow/lib/workbench-options/format-window-title';

/**
 * Text for the `window-title` shell element (STYLING-ENGINE §L).
 * A configured `window.title` template wins and expands with the same
 * variables as the browser tab title; without one the element names
 * the active panel, falling back to the app name. Junk input (a
 * non-string template from a hand-edited layer) behaves as unset.
 */
export function resolveWindowTitleText(input: {
  template: unknown;
  activeFilePath?: string | null | undefined;
  activePanelTitle?: string | null;
}): string {
  if (typeof input.template === 'string' && input.template.trim()) {
    return formatWindowTitle(input.template, { activeFilePath: input.activeFilePath });
  }
  const panel = input.activePanelTitle?.trim();
  return panel ? panel : 'Dockflow';
}
