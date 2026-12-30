import { applyShellLayout } from '@/lib/apply-shell-layout';
import {
  createShellInstance,
  isShellElementPlaced,
  SHELL_ELEMENT_MAP,
  type ShellRegionId,
} from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';

export function addShellElement(elementId: string, region: ShellRegionId, index?: number) {
  const def = SHELL_ELEMENT_MAP.get(elementId);
  if (!def?.allowedRegions.includes(region)) return;
  const config = useAppStore.getState().shellLayout;
  if (!def.multi && isShellElementPlaced(config, elementId)) return;
  const instance = createShellInstance(elementId, region);
  const regions = { ...config.regions };
  const list = [...regions[region]];
  list.splice(index ?? list.length, 0, instance);
  regions[region] = list;
  applyShellLayout({ ...config, regions });
  useAppStore.getState().setSelectedShellInstance(instance.instanceId);
}
