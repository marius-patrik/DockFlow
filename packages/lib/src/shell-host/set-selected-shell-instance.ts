import { getShellHost } from './get-shell-host';

/** Select (or clear) the shell element edited in layout edit mode. */
export function setSelectedShellInstance(instanceId: string | null): void {
  getShellHost().setSelectedShellInstance(instanceId);
}
