import { applyShellLayout } from '@/lib/apply-shell-layout';
import {
  createShellInstance,
  isShellElementPlaced,
  SHELL_ELEMENT_MAP,
  type ShellRegionId,
} from '@/lib/shell-layout';
import { getShellHost } from '@dockflow/lib/shell-host/get-shell-host';

export function addShellElement(elementId: string, region: ShellRegionId, index?: number) {
  const def = SHELL_ELEMENT_MAP.get(elementId);
  if (!def?.allowedRegions.includes(region)) return;
  const config = getShellHost().shellLayoutState()?.config;
  if (!config) return;
  if (!def.multi && isShellElementPlaced(config, elementId)) return;
  const instance = createShellInstance(elementId, region);
  const regions = { ...config.regions };
  const list = [...regions[region]];
  list.splice(index ?? list.length, 0, instance);
  regions[region] = list;
  applyShellLayout({ ...config, regions });
  getShellHost().setSelectedShellInstance(instance.instanceId);
}
