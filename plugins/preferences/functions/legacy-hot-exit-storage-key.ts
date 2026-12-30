/** Pre-scoping key; removed unread so it cannot leak across accounts. */
export function legacyHotExitStorageKey(path: string): string {
  return `dockflow.hotExit.${path}`;
}
