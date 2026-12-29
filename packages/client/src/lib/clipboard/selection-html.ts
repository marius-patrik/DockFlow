export function selectionHtml(): string {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return '';
  const container = document.createElement('div');
  container.appendChild(selection.getRangeAt(0).cloneContents());
  return container.innerHTML;
}
