import { applyShellLayout } from '@/lib/apply-shell-layout';
import { removeShellInstance } from '@/lib/shell-layout';
import { getShellHost } from '@dockflow/lib/shell-host/get-shell-host';

export function removeShellElementInstance(instanceId: string) {
  const config = getShellHost().shellLayoutState()?.config;
  if (!config) return;
  if (getShellHost().selectedShellInstance() === instanceId) {
    getShellHost().setSelectedShellInstance(null);
  }
  applyShellLayout(removeShellInstance(config, instanceId));
}
