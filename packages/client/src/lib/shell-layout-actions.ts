/**
 * Shell layout mutation actions shared by the layout runtime (drag/drop,
 * context menu) and the lazy edit panel.
 */
import { applyShellLayout } from '@/lib/apply-shell-layout';
import {
  createShellInstance,
  findShellInstance,
  isShellElementPlaced,
  removeShellInstance,
  SHELL_ELEMENT_MAP,
  type ShellElementInstance,
  type ShellRegionId,
} from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';

export function updateShellInstance(instanceId: string, patch: Partial<ShellElementInstance>) {
  const config = useAppStore.getState().shellLayout;
  const found = findShellInstance(config, instanceId);
  if (!found) return;
  const regions = { ...config.regions };
  regions[found.region] = regions[found.region].map((entry) =>
    entry.instanceId === instanceId ? { ...entry, ...patch } : entry,
  );
  applyShellLayout({ ...config, regions });
}

export function removeShellElementInstance(instanceId: string) {
  const config = useAppStore.getState().shellLayout;
  if (useAppStore.getState().selectedShellInstance === instanceId) {
    useAppStore.getState().setSelectedShellInstance(null);
  }
  applyShellLayout(removeShellInstance(config, instanceId));
}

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
