import { describe, expect, test } from 'bun:test';
import { applyShellLayout as libApplyShellLayout } from '@dockflow/lib/apply-shell-layout';
import * as libSettings from '@dockflow/lib/settings';
import { applySettings as clientApplySettings } from '../../../packages/client/src/lib/apply-settings';
import { applyShellLayout as clientApplyShellLayout } from '../../../packages/client/src/lib/apply-shell-layout';
import * as clientSettings from '../../../packages/client/src/lib/settings';
import { updateSettingsValues as clientUpdateSettingsValues } from '../../../packages/client/src/lib/update-settings-values';

/**
 * Settings currentValues/listeners are singletons: the Preferences/
 * Appearance plugins write through @dockflow/lib/settings, the shell
 * (App account sync, useSetting) reads through the client path. When
 * the client path held its own copy instead of re-exporting the
 * canonical module, a density edit applied live (shared DOM) but the
 * shell's stale record overwrote it, so it reverted on reload
 * (book PR #1920 headless flow: "settings change persists across
 * reload" FAIL). Same failure class as settings-save-queue-singleton.
 */
describe('settings singleton', () => {
  test('client path re-exports the canonical lib instance', () => {
    // State identity, not function identity: bun mock.module in
    // other test files replaces exports in place, which breaks
    // function identity without creating a second singleton.
    // Two module copies would each hold their own currentValues
    // object; one canonical instance shares it across both paths.
    expect(clientSettings.getSettingsValues()).toBe(libSettings.getSettingsValues());
    expect(typeof clientApplySettings).toBe('function');
    expect(typeof clientUpdateSettingsValues).toBe('function');
    expect(typeof clientSettings.subscribeSettings).toBe('function');
    // Shell-layout persist debounce is a singleton too: two copies
    // each held a timer and could persist a stale captured config
    // over the live layout (layout changing on its own).
    expect(clientApplyShellLayout).toBe(libApplyShellLayout);
  });
});
