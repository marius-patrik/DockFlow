import type { ShellLayoutConfig, ShellRegionId } from '../shell-layout';
import { resolveShellBars, shellBarOrientation } from '../shell-layout';
import type { JsonValue, LayoutContainerNode } from './types';

export function shellRegionNode(
  config: ShellLayoutConfig,
  region: ShellRegionId,
): LayoutContainerNode {
  const bar = resolveShellBars(config).find((entry) => entry.id === region);
  return {
    container: bar && shellBarOrientation(bar.placement) === 'vertical' ? 'column' : 'row',
    id: region,
    children: (config.regions[region] ?? []).map((instance) => ({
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
    })),
  };
}
