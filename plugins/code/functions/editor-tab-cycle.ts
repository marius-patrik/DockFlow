/** Tab-order editor cycling (VS Code Ctrl+PageDown/PageUp): move to
 * the next/previous open editor in tab order, wrapping at both ends.
 * General shell mechanism — any profile keymap can bind these
 * commands, not VS Code-specific. Distinct from the MRU switcher
 * (Ctrl+Tab), which cycles most-recent-first. */
export function editorInTabOrder(
  openIds: readonly string[],
  activeId: string | null,
  delta: 1 | -1,
): string | null {
  if (openIds.length === 0) return null;
  const current = activeId ? openIds.indexOf(activeId) : -1;
  if (current === -1) return delta === 1 ? (openIds[0] ?? '') : (openIds[openIds.length - 1] ?? '');
  const next = (((current + delta) % openIds.length) + openIds.length) % openIds.length;
  return openIds[next] ?? '';
}
