export function editableOf(target: EventTarget | null): HTMLElement | null {
  const element = target as HTMLElement | null;
  if (!element?.closest) return null;
  const editable = element.closest<HTMLElement>(
    'input, textarea, [contenteditable="true"], [contenteditable=""]',
  );
  if (!editable) return null;
  if (editable instanceof HTMLInputElement) {
    const nonText = ['checkbox', 'radio', 'file', 'button', 'submit', 'reset', 'range', 'color'];
    if (nonText.includes(editable.type)) return null;
  }
  return editable;
}
