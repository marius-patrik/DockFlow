export const exportShortcutSet = (shortcuts: Record<string, string>): string =>
  JSON.stringify({ kind: 'dockflow-vector-shortcuts', version: 1, shortcuts }, null, 2);
