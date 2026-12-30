import type { ClipboardPayload } from './clipboard-types';

/** Insert text (or HTML into contenteditable) at the caret of an editable. */
export function insertIntoEditable(element: HTMLElement, payload: ClipboardPayload): boolean {
  element.focus();
  const isContentEditable =
    !(element instanceof HTMLInputElement) && !(element instanceof HTMLTextAreaElement);
  if (isContentEditable && payload.html) {
    if (document.execCommand('insertHTML', false, payload.html)) return true;
  }
  const text = payload.text ?? '';
  if (!text) return false;
  if (document.execCommand('insertText', false, text)) return true;
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    const start = element.selectionStart ?? element.value.length;
    const end = element.selectionEnd ?? start;
    element.setRangeText(text, start, end, 'end');
    element.dispatchEvent(new InputEvent('input', { bubbles: true, data: text }));
    return true;
  }
  return false;
}
