import { applyShellLayout } from '@/lib/apply-shell-layout';
import { findShellInstance, type ShellElementInstance } from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';

export function updateShellInstance(instanceId: string, patch: Partial<ShellElementInstance>) {
  const config = useAppStore.getState().shellLayout;
  const found = findShellInstance(config, instanceId);
  if (!found) return;
  const regions = { ...config.regions };
  regions[found.region] = (regions[found.region] ?? []).map((entry) =>
    entry.instanceId === instanceId ? { ...entry, ...patch } : entry,
  );
  applyShellLayout({ ...config, regions });
}
