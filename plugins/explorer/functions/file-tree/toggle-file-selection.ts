/** Multi-select toggle: additive (Ctrl/Cmd-click) toggles, plain click selects only. */
export function toggleFileSelection(
  current: ReadonlySet<string>,
  path: string,
  additive: boolean,
): ReadonlySet<string> {
  if (!additive) return new Set([path]);
  const next = new Set(current);
  if (next.has(path)) next.delete(path);
  else next.add(path);
  return next;
}
