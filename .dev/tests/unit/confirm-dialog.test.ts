import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { requestConfirm } from '../../../packages/lib/src/confirm/request-confirm';
import { resetConfirmForTests } from '../../../packages/lib/src/confirm/reset-confirm-for-tests';
import { resolveConfirm } from '../../../packages/lib/src/confirm/resolve-confirm';
import { subscribeConfirm } from '../../../packages/lib/src/confirm/subscribe-confirm';
import { tsStructure } from '../../scripts/ts-structure';

const structure = (path: string) =>
  tsStructure(readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8'));

describe('requestConfirm', () => {
  test('resolves true only on action, false on dismissal', async () => {
    resetConfirmForTests();
    const seen: Array<string | null> = [];
    const unsubscribe = subscribeConfirm((pending) => seen.push(pending?.title ?? null));
    const first = requestConfirm({ title: 'First?' });
    const second = requestConfirm({ title: 'Second?' });
    // Sequential queue: second is not visible until first settles.
    expect(seen).toEqual([null, 'First?']);
    resolveConfirm(999_999, true); // stale id is a no-op
    expect(seen).toEqual([null, 'First?']);
    // Resolve via the visible ids captured through subscription order.
    let visibleId = 0;
    const capture = subscribeConfirm((pending) => {
      if (pending) visibleId = pending.id;
    });
    resolveConfirm(visibleId, true);
    await expect(first).resolves.toBe(true);
    expect(seen.at(-1)).toBe('Second?');
    resolveConfirm(visibleId, false);
    await expect(second).resolves.toBe(false);
    expect(seen.at(-1)).toBeNull();
    capture();
    unsubscribe();
  });

  test('outcome labels ride the pending request for the host to render', async () => {
    resetConfirmForTests();
    const seen: Array<{
      action: string | undefined;
      cancel: string | undefined;
      destructive: boolean | undefined;
    }> = [];
    const unsubscribe = subscribeConfirm((pending) => {
      if (pending)
        seen.push({
          action: pending.actionLabel,
          cancel: pending.cancelLabel,
          destructive: pending.destructive,
        });
    });
    const keepArtwork = requestConfirm({
      title: 'Delete the artwork on this layer too?',
      actionLabel: 'Delete artwork too',
      cancelLabel: 'Keep artwork',
      destructive: true,
    });
    expect(seen).toEqual([
      { action: 'Delete artwork too', cancel: 'Keep artwork', destructive: true },
    ]);
    let visibleId = 0;
    const capture = subscribeConfirm((pending) => {
      if (pending) visibleId = pending.id;
    });
    // Picking the outcome-labelled dismissal resolves false, so the
    // caller keeps the artwork while still deleting the layer.
    resolveConfirm(visibleId, false);
    await expect(keepArtwork).resolves.toBe(false);
    capture();
    unsubscribe();
  });

  test('reset settles pending requests false (fail-closed)', async () => {
    resetConfirmForTests();
    const pending = requestConfirm({ title: 'Never answered?' });
    resetConfirmForTests();
    await expect(pending).resolves.toBe(false);
  });
});

describe('native confirm migration (row 42)', () => {
  test('shell surfaces use the in-app dialog, not window.confirm', () => {
    // Tab close (button and Cmd/Ctrl+W) routes through the one
    // canonical guarded close, which owns the in-app confirms; the
    // tab surface itself must route there, not confirm inline.
    const tab = structure('packages/client/src/components/DockviewTab.tsx');
    expect(tab.imports).toContain('@/lib/layout:requestClosePanelById');
    expect(tab.calls).toContain('requestClosePanelById');
    for (const path of [
      'packages/client/src/lib/layout/request-close-panel-by-id.ts',
      'packages/client/src/components/GroupHeaderActions.tsx',
      'plugins/git/components/SourceControl.tsx',
    ]) {
      const surface = structure(path);
      expect(surface.imports).toContain(
        path.startsWith('plugins/')
          ? '@dockflow/lib/confirm/request-confirm:requestConfirm'
          : '@/lib/confirm/request-confirm:requestConfirm',
      );
      expect(surface.calls).toContain('requestConfirm');
    }
  });

  test('host is mounted once in App and copy exists in EN/CS/SK', () => {
    expect(structure('packages/client/src/App.tsx').jsxUsages).toContain('ConfirmDialogHost');
    for (const locale of ['en', 'cs', 'sk']) {
      const copy = structure(
        `packages/client/src/i18n/${locale}/${locale === 'en' ? 'part-17' : 'part-17b'}.ts`,
      );
      expect(copy.identifiers).toContain('confirmDialog');
      expect(copy.identifiers).toContain('closeDirtyTitle');
      expect(copy.identifiers).toContain('syncTitle');
    }
  });
});
