/** True when keyboard focus is in a text-entry surface, so canvas shortcuts yield. */
export function isTypingTarget(): boolean {
  const active = document.activeElement;
  return Boolean(active?.closest('input, textarea, [contenteditable="true"], .monaco-editor'));
}
