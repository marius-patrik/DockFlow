export function isReadOnlyEditable(element: HTMLElement): boolean {
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    return element.readOnly || element.disabled;
  }
  return element.getAttribute('contenteditable') === 'false';
}
