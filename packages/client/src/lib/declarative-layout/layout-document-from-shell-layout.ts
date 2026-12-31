import {
  isShellRegionHidden,
  SHELL_REGIONS,
  type ShellLayoutConfig,
  type ShellRegionId,
} from '../shell-layout';
import { shellRegionNode } from './shell-region-node';
import type { LayoutDocument, LayoutNode } from './types';

/**
 * Seed a layout document from the v8 shell config (migration slice 1):
 * titlebar row, sidebar column + window-area row, statusbar row.
 * Hidden regions move to `detached` with elements preserved, so
 * unhiding/editing can restore them. Pure; rendering unchanged.
 */
export function layoutDocumentFromShellLayout(config: ShellLayoutConfig): LayoutDocument {
  const visible = (region: ShellRegionId) => !isShellRegionHidden(config, region);
  const middle: LayoutNode[] = [];
  if (visible('sidebar')) middle.push(shellRegionNode(config, 'sidebar'));
  middle.push({ windowArea: true, id: 'window-area' });
  const children: LayoutNode[] = [];
  if (visible('titlebar')) children.push(shellRegionNode(config, 'titlebar'));
  children.push({ container: 'row', id: 'main-row', children: middle });
  if (visible('statusbar')) children.push(shellRegionNode(config, 'statusbar'));
  const detached = SHELL_REGIONS.filter(({ id }) => !visible(id)).map(({ id }) =>
    shellRegionNode(config, id),
  );
  return {
    kind: 'layout',
    version: 1,
    root: { container: 'column', id: 'root', children },
    detached: detached.length ? detached : undefined,
  };
}
