import { omitUndefined } from '../omit-undefined';
import type { ShellLayoutConfig, ShellRegionId } from '../shell-layout';
import {
  isShellRegionHidden,
  resolveShellBars,
  SHELL_REGIONS,
  shellBarOrientation,
} from '../shell-layout';
import type { JsonValue, LayoutContainerNode, LayoutDocument, LayoutNode } from './types';

export function shellRegionNode(
  config: ShellLayoutConfig,
  region: ShellRegionId,
): LayoutContainerNode {
  const bar = resolveShellBars(config).find((entry) => entry.id === region);
  return {
    container: bar && shellBarOrientation(bar.placement) === 'vertical' ? 'column' : 'row',
    id: region,
    // Derived nodes carry only set keys, matching the parsed form
    // of the same tree shipped as data (no explicit `undefined`).
    children: (config.regions[region] ?? []).map((instance) =>
      omitUndefined({
        element: instance.elementId,
        id: instance.instanceId,
        size: {
          basis: instance.flexBasis,
          grow: instance.flexGrow,
          shrink: instance.flexShrink,
        },
        props: instance.props
          ? (Object.fromEntries(
              Object.entries(instance.props).filter(([, v]) => v !== undefined),
            ) as Record<string, JsonValue>)
          : undefined,
        style: instance.style,
        extra: { ...(instance.align ? { align: instance.align } : {}), region },
      }),
    ),
  };
}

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
