import { applyShellLayout } from '@/lib/apply-shell-layout';
import { removeShellInstance } from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';

export function removeShellElementInstance(instanceId: string) {
  const config = useAppStore.getState().shellLayout;
  if (useAppStore.getState().selectedShellInstance === instanceId) {
    useAppStore.getState().setSelectedShellInstance(null);
  }
  applyShellLayout(removeShellInstance(config, instanceId));
}
