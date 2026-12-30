import { describe, expect, test } from 'bun:test';
import { copyDeepLink } from '@/lib/deep-links/copy-deep-link';
import { type DeepLinkExecutorDeps, executeDeepLink } from '@/lib/deep-links/execute-deep-link';
import { enqueuePendingDeepLink, takePendingDeepLinks } from '@/lib/deep-links/pending-deep-links';

function fakeDeps(overrides: Partial<DeepLinkExecutorDeps> = {}) {
  const calls: string[] = [];
  const deps: DeepLinkExecutorDeps = {
    openPanel: (panelId) => calls.push(`openPanel:${panelId}`),
    requestSettingsTab: (tab) => calls.push(`settingsTab:${tab}`),
    requestSettingsField: (request) =>
      calls.push(`settingsField:${request.sectionId ?? '-'}:${request.fieldKey}`),
    runCommand: (commandId) => {
      calls.push(`runCommand:${commandId}`);
      return commandId !== 'missing.command';
    },
    runToolbarAction: (actionId) => {
      calls.push(`runToolbarAction:${actionId}`);
      return actionId !== 'missing.action';
    },
    trpc: {
      music: {
        setPlaylistTracks: {
          mutate: async (input: unknown) => {
            calls.push(`mutate:${JSON.stringify(input)}`);
          },
        },
        listPlaylists: {
          query: async (input: unknown) => {
            calls.push(`query:${JSON.stringify(input)}`);
          },
        },
      },
    },
    ...overrides,
  };
  return { calls, deps };
}

describe('deep-link executor routing (PLAN row 23)', () => {
  test('ui.openSettingsField records the field request then opens settings', async () => {
    const { calls, deps } = fakeDeps();
    await executeDeepLink(
      'ui.openSettingsField',
      { sectionId: 'appearance', fieldKey: 'appearance.theme' },
      deps,
    );
    expect(calls).toEqual(['settingsField:appearance:appearance.theme', 'openPanel:settings']);
    await executeDeepLink('ui.openSettingsField', { fieldKey: 'general.language' }, deps);
    expect(calls.at(-2)).toBe('settingsField:-:general.language');
    await expect(executeDeepLink('ui.openSettingsField', {}, deps)).rejects.toThrow(
      'needs fieldKey',
    );
  });

  test('ui.runCommand / ui.runToolbarAction route to the registries, unknown refuses', async () => {
    const { calls, deps } = fakeDeps();
    await executeDeepLink('ui.runCommand', { commandId: 'view.toggleSidebar' }, deps);
    await executeDeepLink('ui.runToolbarAction', { actionId: 'tab.pin' }, deps);
    expect(calls).toEqual(['runCommand:view.toggleSidebar', 'runToolbarAction:tab.pin']);
    await expect(
      executeDeepLink('ui.runCommand', { commandId: 'missing.command' }, deps),
    ).rejects.toThrow('Unknown command "missing.command"');
    await expect(
      executeDeepLink('ui.runToolbarAction', { actionId: 'missing.action' }, deps),
    ).rejects.toThrow('Unknown toolbar action "missing.action"');
    await expect(executeDeepLink('ui.runCommand', {}, deps)).rejects.toThrow('needs commandId');
    await expect(executeDeepLink('ui.runToolbarAction', {}, deps)).rejects.toThrow(
      'needs actionId',
    );
  });

  test('unknown ui.* refuses by name instead of falling through to tRPC', async () => {
    const { deps } = fakeDeps();
    await expect(executeDeepLink('ui.explodeEverything', {}, deps)).rejects.toThrow(
      'Unknown action "ui.explodeEverything"',
    );
  });

  test('tRPC paths strip reserved MCP fields (_confirm/_idempotencyKey)', async () => {
    const { calls, deps } = fakeDeps();
    await executeDeepLink(
      'music.setPlaylistTracks',
      { playlistId: 'p1', _confirm: 'token', _idempotencyKey: 'key' },
      deps,
    );
    await executeDeepLink('music.listPlaylists', {}, deps);
    expect(calls).toEqual(['mutate:{"playlistId":"p1"}', 'query:{}']);
    await expect(executeDeepLink('music.nope', {}, deps)).rejects.toThrow('Unknown action');
  });

  test('pending-after-sign-in queue holds order and drains once', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    };
    expect(enqueuePendingDeepLink('dockflow://action/music.listPlaylists', storage)).toBe(true);
    expect(enqueuePendingDeepLink('/link/settings.get', storage)).toBe(true);
    expect(takePendingDeepLinks(storage)).toEqual([
      'dockflow://action/music.listPlaylists',
      '/link/settings.get',
    ]);
    expect(takePendingDeepLinks(storage)).toEqual([]);
    expect(enqueuePendingDeepLink('/link/settings.get', null)).toBe(false);
    store.set('dockflow.pendingDeepLinks', 'not json');
    expect(takePendingDeepLinks(storage)).toEqual([]);
  });

  test('copy-link builds https against the origin and the scheme spelling', async () => {
    const written: string[] = [];
    const write = async (text: string) => {
      written.push(text);
      return true;
    };
    const https = await copyDeepLink(
      'ui.openPanel',
      { panelId: 'appearance' },
      { origin: 'https://host.example:8443', write },
    );
    const scheme = await copyDeepLink(
      'ui.openPanel',
      { panelId: 'appearance' },
      { origin: 'https://host.example:8443', form: 'scheme', write },
    );
    expect(https).toBe('https://host.example:8443/link/ui.openPanel?panelId=appearance');
    expect(scheme).toBe('dockflow://action/ui.openPanel?panelId=appearance');
    expect(written).toEqual([https, scheme]);
    await expect(
      copyDeepLink('keychain.getSecret', {}, { origin: 'https://h.example', write }),
    ).rejects.toThrow('never linkable');
    expect(written).toHaveLength(2);
  });
});
