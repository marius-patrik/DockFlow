import { describe, expect, test } from 'bun:test';
import * as clientQueue from '../../../packages/client/src/lib/settings-save-queue';
import * as libQueue from '../../../packages/lib/src/settings-save-queue';

/**
 * The settings save queue and its optimistic-concurrency base
 * (baseUpdatedAt/baseVersion) are singletons: the Preferences panel
 * imports them from @dockflow/lib, the shell account sync from the
 * client path. When the client path held its own copy instead of
 * re-exporting the canonical module, the two queues raced and
 * settings.save 409ed against our own write (PR #1870 CI, headless
 * smoke shard 5/6, Appearance panel).
 */
describe('settings save queue singleton', () => {
  test('client path re-exports the canonical lib instance', () => {
    expect(clientQueue.settingsSaveQueue).toBe(libQueue.settingsSaveQueue);
    expect(clientQueue.noteSettingsServerUpdatedAt).toBe(libQueue.noteSettingsServerUpdatedAt);
    expect(clientQueue.settingsServerUpdatedAt).toBe(libQueue.settingsServerUpdatedAt);
    expect(clientQueue.noteSettingsServerVersion).toBe(libQueue.noteSettingsServerVersion);
    expect(clientQueue.settingsServerVersion).toBe(libQueue.settingsServerVersion);
  });

  test('a base noted via one path is the base read via the other', () => {
    clientQueue.clearSettingsServerUpdatedAt();
    clientQueue.noteSettingsServerUpdatedAt('2026-12-31T15:00:00.000Z');
    clientQueue.noteSettingsServerVersion(7);
    expect(libQueue.settingsServerUpdatedAt()).toBe('2026-12-31T15:00:00.000Z');
    expect(libQueue.settingsServerVersion()).toBe(7);
    libQueue.clearSettingsServerUpdatedAt();
    expect(clientQueue.settingsServerUpdatedAt()).toBeNull();
    expect(clientQueue.settingsServerVersion()).toBeUndefined();
  });
});
