/**
 * Whether a DOM target owns its own text undo (UX §12 mod+z scope):
 * inputs, textareas, selects, contenteditable and Monaco keep the
 * keystroke; panel-level undo handlers stand down for them.
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.isContentEditable ||
    target.closest('.monaco-editor') !== null
  );
}
