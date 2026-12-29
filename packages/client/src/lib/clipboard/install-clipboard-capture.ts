import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { blobToDataUrl } from './blob-to-data-url';
import { clipboardManagerState } from './clipboard-manager-state';
import { editableOf } from './editable-of';
import { isSensitiveTarget } from './is-sensitive-target';
import { recordClipboard } from './record-clipboard';
import { selectionHtml } from './selection-html';
import { selectionTextIn } from './selection-text-in';

/**
 * Record copy/cut/paste anywhere in the app into history and track the
 * last focused editable (for paste-back from the manager). Sensitive
 * targets are skipped. Install once from the shell.
 */
export function installClipboardCapture(): () => void {
  if (clipboardManagerState.captureInstalled) return () => undefined;
  clipboardManagerState.captureInstalled = true;

  const onCopyCut = (event: ClipboardEvent) => {
    if (isSensitiveTarget(event.target)) return;
    const editable = editableOf(event.target);
    const text = selectionTextIn(editable);
    if (!text) return;
    const html = editable ? '' : selectionHtml();
    recordClipboard(
      html && html !== text ? { text, html } : { text },
      event.type === 'cut' ? 'Cut' : 'Copy',
    );
  };

  const onPaste = (event: ClipboardEvent) => {
    if (isSensitiveTarget(event.target)) return;
    const data = event.clipboardData;
    if (!data) return;
    const files = [...data.files];
    const image = files.find((file) => file.type.startsWith('image/'));
    if (image) {
      void blobToDataUrl(image)
        .then((imageDataUrl) => recordClipboard({ imageDataUrl }, 'Paste'))
        .catch((error: unknown) =>
          reportCaughtError('record pasted image in clipboard history', error),
        );
      return;
    }
    const text = data.getData('text/plain');
    const html = data.getData('text/html');
    if (text || html) {
      recordClipboard(html && html !== text ? { text, html } : { text }, 'Paste');
    }
  };

  const onFocusIn = (event: FocusEvent) => {
    const editable = editableOf(event.target);
    if (editable && !isSensitiveTarget(event.target)) clipboardManagerState.lastEditable = editable;
  };

  document.addEventListener('copy', onCopyCut, true);
  document.addEventListener('cut', onCopyCut, true);
  document.addEventListener('paste', onPaste, true);
  document.addEventListener('focusin', onFocusIn, true);
  return () => {
    clipboardManagerState.captureInstalled = false;
    document.removeEventListener('copy', onCopyCut, true);
    document.removeEventListener('cut', onCopyCut, true);
    document.removeEventListener('paste', onPaste, true);
    document.removeEventListener('focusin', onFocusIn, true);
  };
}
