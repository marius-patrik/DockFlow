import { captureEnabled } from './capture-enabled';
import { clipboardHistoryState } from './clipboard-history-state';
import { MAX_IMAGE_DATA_URL, MAX_TEXT } from './clipboard-limits';
import type { ClipboardHistoryItem, ClipboardKind, ClipboardPayload } from './clipboard-types';
import { emitClipboardHistoryChange } from './emit-clipboard-history-change';
import { hashPayload } from './hash-payload';
import { previewFor } from './preview-for';
import { pruneLocalClipboardHistory } from './prune-local-clipboard-history';
import { saveLocalClipboardHistory } from './save-local-clipboard-history';
import { sortClipboardHistoryItems } from './sort-clipboard-history-items';
import { syncClipboardAdd } from './sync-clipboard-add';

export function recordClipboard(payload: ClipboardPayload, source?: string): void {
  if (!captureEnabled()) return;
  const kind: ClipboardKind = payload.files?.length
    ? 'files'
    : payload.imageDataUrl
      ? 'image'
      : payload.html
        ? 'html'
        : 'text';
  const text = (payload.files?.length ? payload.files.join('\n') : (payload.text ?? '')).slice(
    0,
    MAX_TEXT,
  );
  const html = (payload.html ?? '').slice(0, MAX_TEXT);
  const imageDataUrl =
    payload.imageDataUrl && payload.imageDataUrl.length <= MAX_IMAGE_DATA_URL
      ? payload.imageDataUrl
      : null;
  if (kind !== 'image' && !text && !html) return;
  if (kind === 'image' && !imageDataUrl) return;
  const hash = hashPayload(kind, text, html, imageDataUrl ?? '');
  const now = new Date().toISOString();
  const existing = clipboardHistoryState.items.find((item) => item.hash === hash);
  if (existing) {
    existing.updatedAt = now;
    if (source) existing.source = source;
    sortClipboardHistoryItems();
    saveLocalClipboardHistory();
    emitClipboardHistoryChange();
    syncClipboardAdd(existing);
    return;
  }
  clipboardHistoryState.localCounter += 1;
  const item: ClipboardHistoryItem = {
    localId: `clip-${Date.now().toString(36)}-${clipboardHistoryState.localCounter}`,
    serverId: null,
    kind,
    text: text || null,
    html: html || null,
    imageDataUrl,
    preview: previewFor(kind, payload),
    source: source ?? null,
    pinned: false,
    hash,
    createdAt: now,
    updatedAt: now,
  };
  clipboardHistoryState.items.unshift(item);
  sortClipboardHistoryItems();
  pruneLocalClipboardHistory();
  saveLocalClipboardHistory();
  emitClipboardHistoryChange();
  syncClipboardAdd(item);
}
