import { applyShellLayout } from '@/lib/apply-shell-layout';
import {
  createShellInstance,
  isElementAllowedInBar,
  isShellElementPlaced,
  resolveShellBars,
  SHELL_ELEMENT_MAP,
  type ShellRegionId,
} from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';

export function addShellElement(elementId: string, region: ShellRegionId, index?: number) {
  const def = SHELL_ELEMENT_MAP.get(elementId);
  const config = useAppStore.getState().shellLayout;
  const bar = resolveShellBars(config).find((entry) => entry.id === region);
  if (!def || !bar || !isElementAllowedInBar(elementId, bar)) return;
  if (!def.multi && isShellElementPlaced(config, elementId)) return;
  const instance = createShellInstance(elementId, region);
  const regions = { ...config.regions };
  const list = [...(regions[region] ?? [])];
  list.splice(index ?? list.length, 0, instance);
  regions[region] = list;
  applyShellLayout({ ...config, regions });
  useAppStore.getState().setSelectedShellInstance(instance.instanceId);
}
