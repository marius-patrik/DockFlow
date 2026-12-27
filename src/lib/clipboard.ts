/**
 * Programmatic clipboard API + history, used app-wide instead of ad-hoc
 * `navigator.clipboard` calls.
 *
 * - writeText / writeRich / writeImage / readText / readPayload with an
 *   execCommand fallback for non-secure contexts and a toast when the
 *   browser denies permission (paste needs a user gesture / permission
 *   in some browsers; ⌘V always works because the browser delivers it).
 * - History: every copy/cut/paste in the app and every programmatic
 *   write is recorded (text, rich HTML, images, file paths) unless
 *   marked sensitive. Password fields, [data-clipboard-sensitive]
 *   subtrees and explicit `history: false` writes (keychain secrets)
 *   are NEVER recorded. Persisted in localStorage and mirrored to
 *   Postgres per account via a sync handler the shell registers
 *   (ClipboardSync in components/ClipboardManager.tsx).
 * - Context providers: panels (terminal, Monaco, database grid, file
 *   tree, browser) register cut/copy/paste/select-all behaviour for a
 *   DOM subtree; the global context menu resolves the nearest provider.
 * - Internal file clipboard for copy/cut/paste of workspace files.
 */

/**
 * Migration barrel: implementations live one function per file in
 * `./clipboard/`; importers keep this stable path.
 */
export { blobToDataUrl } from './clipboard/blob-to-data-url';
export { clearClipboardHistory } from './clipboard/clear-clipboard-history';
export { clipboardHistorySize } from './clipboard/clipboard-history-size';
export type {
  ClipboardContextProvider,
  ClipboardHistoryItem,
  ClipboardKind,
  ClipboardPayload,
  ClipboardSyncHandler,
  FileClipboard,
} from './clipboard/clipboard-types';
export { closeClipboardManager } from './clipboard/close-clipboard-manager';
export { copyHistoryItem } from './clipboard/copy-history-item';
export { dataUrlToBlob } from './clipboard/data-url-to-blob';
export { editableOf } from './clipboard/editable-of';
export { findClipboardProvider } from './clipboard/find-clipboard-provider';
export { getFileClipboard } from './clipboard/get-file-clipboard';
export { getLastEditable } from './clipboard/get-last-editable';
export { insertIntoEditable } from './clipboard/insert-into-editable';
export { installClipboardCapture } from './clipboard/install-clipboard-capture';
export { isReadOnlyEditable } from './clipboard/is-read-only-editable';
export { isSensitiveTarget } from './clipboard/is-sensitive-target';
export { mergeServerClipboard } from './clipboard/merge-server-clipboard';
export { openClipboardManager } from './clipboard/open-clipboard-manager';
export { readClipboardPayload } from './clipboard/read-clipboard-payload';
export { readClipboardText } from './clipboard/read-clipboard-text';
export { recordClipboard } from './clipboard/record-clipboard';
export { registerClipboardProvider } from './clipboard/register-clipboard-provider';
export { removeClipboardItem } from './clipboard/remove-clipboard-item';
export { selectAllIn } from './clipboard/select-all-in';
export { selectionHtml } from './clipboard/selection-html';
export { selectionTextIn } from './clipboard/selection-text-in';
export { setClipboardAccount } from './clipboard/set-clipboard-account';
export { setClipboardPinned } from './clipboard/set-clipboard-pinned';
export { setClipboardSyncHandler } from './clipboard/set-clipboard-sync-handler';
export { setFileClipboard } from './clipboard/set-file-clipboard';
export { useClipboardHistory } from './clipboard/use-clipboard-history';
export { useClipboardManagerOpen } from './clipboard/use-clipboard-manager-open';
export { useFileClipboard } from './clipboard/use-file-clipboard';
export { writeClipboardImage } from './clipboard/write-clipboard-image';
export { writeClipboardRich } from './clipboard/write-clipboard-rich';
export { writeClipboardText } from './clipboard/write-clipboard-text';
