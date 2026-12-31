import { applyShellLayout } from '@dockflow/lib/apply-shell-layout';
import { getShellHost } from '@dockflow/lib/shell-host/get-shell-host';
import { removeShellInstance } from '@dockflow/lib/shell-layout';

export function removeShellElementInstance(instanceId: string) {
  const config = getShellHost().shellLayoutState()?.config;
  if (!config) return;
  if (getShellHost().selectedShellInstance() === instanceId) {
    getShellHost().setSelectedShellInstance(null);
  }
  applyShellLayout(removeShellInstance(config, instanceId));
}
