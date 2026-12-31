import { resolveShellBars, type ShellLayoutConfig } from './shell-element-catalogue';
import { withShellRegionVisible } from './with-shell-region-visible';

/** Apply explicit visibility choices; regions without a boolean choice
 * keep the config's current hidden state (stored layouts and profiles
 * that predate the keys keep working). */
export function withShellRegionVisibility(
  config: ShellLayoutConfig,
  visibility: Partial<Record<string, boolean>>,
): ShellLayoutConfig {
  let next = config;
  for (const { id } of resolveShellBars(config)) {
    const visible = visibility[id];
    if (typeof visible === 'boolean') next = withShellRegionVisible(next, id, visible);
  }
  return next;
}
