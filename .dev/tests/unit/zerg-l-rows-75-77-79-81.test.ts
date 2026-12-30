import { describe, expect, test } from 'bun:test';
import { assignBrowserTabGroup } from '@dockflow/plugin-browser/functions/browser-tab-groups/assign-browser-tab-group';
import { groupBrowserTabs } from '@dockflow/plugin-browser/functions/browser-tab-groups/group-browser-tabs';
import { parseBrowserTabGroups } from '@dockflow/plugin-browser/functions/browser-tab-groups/parse-browser-tab-groups';
import { removeBrowserTabGroup } from '@dockflow/plugin-browser/functions/browser-tab-groups/remove-browser-tab-group';
import { upsertBrowserTabGroup } from '@dockflow/plugin-browser/functions/browser-tab-groups/upsert-browser-tab-group';
import {
  diagramCursorColor,
  diagramCursorInitials,
} from '@dockflow/plugin-diagram/functions/diagram-cursors/diagram-cursor';
import { parseDiagramCursorMessage } from '@dockflow/plugin-diagram/functions/diagram-cursors/parse-diagram-cursor-message';
import { upsertDiagramCursor } from '@dockflow/plugin-diagram/functions/diagram-cursors/upsert-diagram-cursor';
import { buildDockflowLink } from '../../../packages/client/src/lib/deep-links/build-dockflow-link';
import { classifyDeepLink } from '../../../packages/client/src/lib/deep-links/classify-deep-link';
import { parseDockflowLink } from '../../../packages/client/src/lib/deep-links/parse-dockflow-link';
import { resolveDeepLinkConfirmation } from '../../../packages/client/src/lib/deep-links/resolve-deep-link-confirmation';
import { diagramCursorColor } from '../../../packages/client/src/lib/diagram-cursors/diagram-cursor-color';
import { diagramCursorInitials } from '../../../packages/client/src/lib/diagram-cursors/diagram-cursor-initials';
import { parseDiagramCursorMessage } from '../../../packages/client/src/lib/diagram-cursors/parse-diagram-cursor-message';
import { upsertDiagramCursor } from '../../../packages/client/src/lib/diagram-cursors/upsert-diagram-cursor';
import { buildCanonicalPayload } from '../../../packages/client/src/lib/language-pack/build-canonical-payload';
import { canonicalNamespaceForKey } from '../../../packages/client/src/lib/language-pack/canonical-namespace-for-key';
import { exportLanguagePack } from '../../../packages/client/src/lib/language-pack/export-language-pack';
import { importLanguagePack } from '../../../packages/client/src/lib/language-pack/import-language-pack';
import type { LanguagePack } from '../../../packages/client/src/lib/language-pack/language-pack-types';
import { parseCanonicalPayload } from '../../../packages/client/src/lib/language-pack/parse-canonical-payload';
import { assignBrowserTabGroup } from '../../../plugins/browser/functions/browser-tab-groups/assign-browser-tab-group';
import { groupBrowserTabs } from '../../../plugins/browser/functions/browser-tab-groups/group-browser-tabs';
import { parseBrowserTabGroups } from '../../../plugins/browser/functions/browser-tab-groups/parse-browser-tab-groups';
import { removeBrowserTabGroup } from '../../../plugins/browser/functions/browser-tab-groups/remove-browser-tab-group';
import { upsertBrowserTabGroup } from '../../../plugins/browser/functions/browser-tab-groups/upsert-browser-tab-group';

describe('row 75 language pack canonical payload', () => {
  test('groups keys into sorted namespace modules with VS Code placeholders', () => {
    const payload = buildCanonicalPayload({
      'music.queue.count': '{{count}} tracks',
      'browser.title': 'Browser',
      'browser.newTab': 'New tab',
      plain: 'Plain',
    });
    expect(Object.keys(payload.contents)).toEqual([
      'dockflow/browser',
      'dockflow/music',
      'dockflow/plain',
    ]);
    expect(payload.contents['dockflow/browser']).toEqual({
      'browser.newTab': 'New tab',
      'browser.title': 'Browser',
    });
    expect(payload.contents['dockflow/music']?.['music.queue.count']).toBe('{count} tracks');
    expect(canonicalNamespaceForKey('settings.language')).toBe('settings');
    expect(canonicalNamespaceForKey('')).toBe('shell');
  });

  test('canonical payload round-trips and duplicate keys refuse', () => {
    const messages = { 'browser.title': 'Browser', 'music.title': 'Music' };
    const parsed = parseCanonicalPayload(buildCanonicalPayload(messages));
    expect(parsed.messages).toEqual(messages);
    expect(parsed.namespaces).toEqual({ 'browser.title': 'browser', 'music.title': 'music' });
    expect(() =>
      parseCanonicalPayload({
        contents: { 'dockflow/a': { 'x.y': '1' }, 'dockflow/b': { 'x.y': '2' } },
      }),
    ).toThrow('more than one module');
  });

  test('export defaults to canonical modules and re-imports losslessly', async () => {
    const pack: LanguagePack = {
      manifest: {
        name: 'dockflow-language-pack-cs',
        publisher: 'dockflow',
        version: '1.0.0',
        categories: ['Language Packs'],
        contributes: {
          localizations: [
            {
              languageId: 'cs',
              languageName: 'Czech',
              localizedLanguageName: 'Čeština',
              translations: [{ id: 'dockflow.dockflow', path: './translations/cs.i18n.json' }],
            },
          ],
        },
        dockflow: { localization: { formatVersion: 1, messageFormat: 'vscode' } },
      },
      messages: { cs: { 'browser.title': 'Prohlížeč', 'music.title': 'Hudba' } },
      messageFormat: 'vscode',
      source: 'test',
      installedAt: 1,
      enabled: true,
    };
    const imported = await importLanguagePack(exportLanguagePack(pack), 'pack.vsix');
    expect(imported.messages.cs).toEqual(pack.messages.cs);
    expect(imported.manifest.dockflow?.localization?.namespaces).toEqual(['browser', 'music']);
    const flat = await importLanguagePack(
      exportLanguagePack(pack, { payload: 'flat' }),
      'pack.vsix',
    );
    expect(flat.messages.cs).toEqual(pack.messages.cs);
  });
});

describe('row 77 browser named tab groups', () => {
  test('create, assign, group, unassign and delete keep tabs intact', () => {
    let state = upsertBrowserTabGroup(
      { groups: [], assignments: {} },
      { name: 'Research', tabId: 't1', color: 'purple', id: 'g1' },
    );
    state = upsertBrowserTabGroup(state, { name: 'research', tabId: 't2', color: 'red' });
    expect(state.groups).toEqual([
      { id: 'g1', name: 'Research', color: 'purple', collapsed: false },
    ]);
    const tabs = [{ id: 't1' }, { id: 't2' }, { id: 't3' }];
    const { grouped, ungrouped } = groupBrowserTabs(state, tabs);
    expect(grouped[0]?.tabs.map((tab) => tab.id)).toEqual(['t1', 't2']);
    expect(ungrouped.map((tab) => tab.id)).toEqual(['t3']);
    state = assignBrowserTabGroup(state, 't1', null);
    expect(state.assignments).toEqual({ t2: 'g1' });
    state = removeBrowserTabGroup(state, 'g1');
    expect(state).toEqual({ groups: [], assignments: {} });
    expect(() => upsertBrowserTabGroup(state, { name: '  ', tabId: 't1' })).toThrow('empty');
  });

  test('persisted groups parse back with assignments to known groups only', () => {
    const state = parseBrowserTabGroups(
      JSON.stringify({
        groups: [{ id: 'g1', name: 'Work', color: 'green', collapsed: true }],
        assignments: { t1: 'g1', t2: 'gone' },
      }),
    );
    expect(state.groups[0]?.color).toBe('green');
    expect(state.assignments).toEqual({ t1: 'g1' });
    expect(parseBrowserTabGroups('not json')).toEqual({ groups: [], assignments: {} });
  });
});

describe('row 79 diagram real-time cursors', () => {
  const cursor = {
    peerId: 'peer-a',
    name: 'Ada Lovelace',
    documentKey: 'doc-1',
    x: 10,
    y: 20,
    updatedAt: 1000,
  };
  test('peer cursors merge, self/other-document/stale prune', () => {
    const options = { selfPeerId: 'me', documentKey: 'doc-1', now: 2000, staleMs: 5000 };
    let cursors = upsertDiagramCursor([], cursor, options);
    expect(cursors).toEqual([cursor]);
    cursors = upsertDiagramCursor(cursors, { ...cursor, peerId: 'me' }, options);
    expect(cursors).toEqual([cursor]);
    cursors = upsertDiagramCursor(
      cursors,
      { ...cursor, peerId: 'peer-b', documentKey: 'doc-2' },
      options,
    );
    expect(cursors.map((entry) => entry.peerId)).toEqual(['peer-a']);
    cursors = upsertDiagramCursor(cursors, { ...cursor, x: 99, updatedAt: 2000 }, options);
    expect(cursors[0]?.x).toBe(99);
    expect(
      upsertDiagramCursor(cursors, { ...cursor, updatedAt: 2000 }, { ...options, now: 9000 }),
    ).toEqual([]);
  });

  test('messages validate and identity renders deterministically', () => {
    expect(parseDiagramCursorMessage({ kind: 'cursor', ...cursor })).toEqual(cursor);
    expect(parseDiagramCursorMessage({ kind: 'cursor', ...cursor, x: 'left' })).toBeNull();
    expect(diagramCursorColor('peer-a')).toBe(diagramCursorColor('peer-a'));
    expect(diagramCursorInitials('Ada Lovelace')).toBe('AL');
  });
});

describe('row 81 deep link write confirmation setting', () => {
  test('scheme and https spellings parse to the same target', () => {
    expect(
      parseDockflowLink('dockflow://action/ui.openPanel?panelId=appearance&tab=profiles'),
    ).toEqual({
      path: 'ui.openPanel',
      input: { panelId: 'appearance', tab: 'profiles' },
      form: 'scheme',
    });
    expect(parseDockflowLink('https://host.example/link/music.listPlaylists?limit=5')).toEqual({
      path: 'music.listPlaylists',
      input: { limit: 5 },
      form: 'https',
    });
    const built = buildDockflowLink('ui.openPanel', { panelId: 'browser' });
    expect(parseDockflowLink(built).input).toEqual({ panelId: 'browser' });
    expect(() => parseDockflowLink('dockflow://action/keychain.getSecret')).toThrow(
      'never linkable',
    );
  });

  test('confirmation follows class and the setting, gated always confirms', () => {
    expect(classifyDeepLink('ui.openPanel')).toBe('read');
    expect(classifyDeepLink('music.setPlaylistTracks')).toBe('write');
    expect(classifyDeepLink('files.deleteFile')).toBe('gated');
    expect(resolveDeepLinkConfirmation('read', true)).toBe('run');
    expect(resolveDeepLinkConfirmation('write', true)).toBe('confirm');
    expect(resolveDeepLinkConfirmation('write', false)).toBe('run');
    expect(resolveDeepLinkConfirmation('gated', false)).toBe('confirm-gated');
  });
});
