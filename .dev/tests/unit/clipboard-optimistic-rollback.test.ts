import { describe, expect, test } from 'bun:test';
import { clearClipboardHistory } from '../../../packages/client/src/lib/clipboard/clear-clipboard-history';
import { clipboardHistoryState } from '../../../packages/client/src/lib/clipboard/clipboard-history-state';
import type { ClipboardHistoryItem } from '../../../packages/client/src/lib/clipboard/clipboard-types';
import { reconcileClipboardSync } from '../../../packages/client/src/lib/clipboard/reconcile-clipboard-sync';
import { removeClipboardItem } from '../../../packages/client/src/lib/clipboard/remove-clipboard-item';
import { setClipboardPinned } from '../../../packages/client/src/lib/clipboard/set-clipboard-pinned';

function item(localId: string, pinned = false): ClipboardHistoryItem {
  return {
    localId,
    serverId: 1,
    kind: 'text',
    text: localId,
    html: null,
    imageDataUrl: null,
    preview: localId,
    source: null,
    pinned,
    hash: localId,
    createdAt: '2026-12-28T00:00:00.000Z',
    updatedAt: '2026-12-28T00:00:00.000Z',
  };
}

function failingHandler() {
  const fail = () => Promise.reject(new Error('offline'));
  clipboardHistoryState.syncHandler = {
    add: async () => null,
    remove: fail,
    setPinned: fail,
    clear: fail,
    prune: async () => undefined,
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('optimistic clipboard rollback (UX §10)', () => {
  test('reconcile keeps the change on success and explains a rollback on failure', async () => {
    let rolledBack = 0;
    let notified = 0;
    const rollback = () => {
      rolledBack += 1;
      return true;
    };
    const notify = () => {
      notified += 1;
    };
    expect(await reconcileClipboardSync(Promise.resolve(), rollback, notify)).toBe(true);
    expect(rolledBack).toBe(0);
    expect(await reconcileClipboardSync(Promise.reject(new Error('x')), rollback, notify)).toBe(
      false,
    );
    expect(rolledBack).toBe(1);
    expect(notified).toBe(1);
    // Superseded change: rollback declines, no toast.
    expect(await reconcileClipboardSync(Promise.reject(new Error('x')), () => false, notify)).toBe(
      false,
    );
    expect(notified).toBe(1);
  });

  test('failed pin sync restores the previous pinned state', async () => {
    clipboardHistoryState.items = [item('a')];
    failingHandler();
    setClipboardPinned('a', true);
    expect(clipboardHistoryState.items[0]?.pinned).toBe(true);
    await settle();
    expect(clipboardHistoryState.items[0]?.pinned).toBe(false);
  });

  test('failed delete sync restores the item at its place', async () => {
    clipboardHistoryState.items = [item('a'), item('b'), item('c')];
    failingHandler();
    removeClipboardItem('b');
    expect(clipboardHistoryState.items.map((entry) => entry.localId)).toEqual(['a', 'c']);
    await settle();
    expect(clipboardHistoryState.items.map((entry) => entry.localId)).toEqual(['a', 'b', 'c']);
  });

  test('failed clear sync restores cleared items, pinned kept throughout', async () => {
    clipboardHistoryState.items = [item('a'), item('b', true), item('c')];
    failingHandler();
    clearClipboardHistory(true);
    expect(clipboardHistoryState.items.map((entry) => entry.localId)).toEqual(['b']);
    await settle();
    expect(clipboardHistoryState.items.map((entry) => entry.localId)).toEqual(['a', 'b', 'c']);
    clipboardHistoryState.syncHandler = null;
    clipboardHistoryState.items = [];
  });
});
