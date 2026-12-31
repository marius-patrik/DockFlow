import { applyShellLayout } from '@/lib/apply-shell-layout';
import { findShellInstance, type ShellElementInstance } from '@/lib/shell-layout';
import { getShellHost } from '@dockflow/lib/shell-host/get-shell-host';

export function updateShellInstance(instanceId: string, patch: Partial<ShellElementInstance>) {
  const config = getShellHost().shellLayoutState()?.config;
  if (!config) return;
  const found = findShellInstance(config, instanceId);
  if (!found) return;
  const regions = { ...config.regions };
  regions[found.region] = regions[found.region].map((entry) =>
    entry.instanceId === instanceId ? { ...entry, ...patch } : entry,
  );
  applyShellLayout({ ...config, regions });
}
