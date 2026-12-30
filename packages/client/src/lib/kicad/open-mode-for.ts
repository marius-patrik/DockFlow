/** Files outside the workspace open read-only (Save As to edit). */
export function openModeFor(path: string, workspaceRoot: string): 'read-write' | 'read-only' {
  const normalise = (value: string) => value.replace(/\\/g, '/').replace(/\/+$/, '');
  const root = normalise(workspaceRoot);
  const target = normalise(path);
  if (!root) return target.startsWith('/') ? 'read-only' : 'read-write';
  return target === root || target.startsWith(`${root}/`) ? 'read-write' : 'read-only';
}
