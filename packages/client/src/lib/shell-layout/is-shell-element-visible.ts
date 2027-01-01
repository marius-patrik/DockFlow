import { isShellRegionHidden } from './is-shell-region-hidden';
import { resolveShellBars, type ShellLayoutConfig } from './shell-element-catalogue';

/** Placed in a region that actually renders (not hidden). The panel
 * toolbar fallback keys off this for `toolbar-actions`: placed in a
 * hidden titlebar counts as not placed, so panels get their own. */
export function isShellElementVisible(config: ShellLayoutConfig, elementId: string): boolean {
  return resolveShellBars(config).some(
    ({ id }) =>
      !isShellRegionHidden(config, id) &&
      (config.regions[id] ?? []).some((instance) => instance.elementId === elementId),
  );
}
