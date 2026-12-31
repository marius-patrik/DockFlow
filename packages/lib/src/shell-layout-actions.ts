/**
 * Shell layout mutation actions shared by the layout runtime (drag/drop,
 * context menu) and the lazy edit panel.
 */
import { applyShellLayout } from './apply-shell-layout';
import { getShellHost } from './shell-host/get-shell-host';
import {
  createShellInstance,
  findShellInstance,
  isElementAllowedInBar,
  isShellElementPlaced,
  removeShellInstance,
  resolveShellBars,
  SHELL_ELEMENT_MAP,
  type ShellElementInstance,
  type ShellRegionId,
} from './shell-layout';

export function updateShellInstance(instanceId: string, patch: Partial<ShellElementInstance>) {
  const config = getShellHost().shellLayoutState()?.config;
  if (!config) return;
  const found = findShellInstance(config, instanceId);
  if (!found) return;
  const regions = { ...config.regions };
  regions[found.region] = (regions[found.region] ?? []).map((entry) =>
    entry.instanceId === instanceId ? { ...entry, ...patch } : entry,
  );
  applyShellLayout({ ...config, regions });
}

export function removeShellElementInstance(instanceId: string) {
  const config = getShellHost().shellLayoutState()?.config;
  if (!config) return;
  if (getShellHost().selectedShellInstance() === instanceId) {
    getShellHost().setSelectedShellInstance(null);
  }
  applyShellLayout(removeShellInstance(config, instanceId));
}

export function addShellElement(elementId: string, region: ShellRegionId, index?: number) {
  const def = SHELL_ELEMENT_MAP.get(elementId);
  const config = getShellHost().shellLayoutState()?.config;
  if (!config || !def) return;
  const bar = resolveShellBars(config).find((entry) => entry.id === region);
  if (!bar || !isElementAllowedInBar(elementId, bar)) return;
  if (!def.multi && isShellElementPlaced(config, elementId)) return;
  const instance = createShellInstance(elementId, region);
  const regions = { ...config.regions };
  const list = [...(regions[region] ?? [])];
  list.splice(index ?? list.length, 0, instance);
  regions[region] = list;
  applyShellLayout({ ...config, regions });
  getShellHost().setSelectedShellInstance(instance.instanceId);
}
