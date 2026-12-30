import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { tsStructure } from '../../scripts/ts-structure';

const structure = (path: string) =>
  tsStructure(readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8'));

describe('settings tab deep-link (setup pick-a-look)', () => {
  test('request survives mount via storage and reaches open panel via event', async () => {
    const store = new Map<string, string>();
    const events: { type: string; detail: unknown }[] = [];
    const globals = globalThis as Record<string, unknown>;
    const previousStorage = globals.sessionStorage;
    const previousWindow = globals.window;
    globals.sessionStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    };
    globals.window = {
      dispatchEvent: (event: { type: string; detail: unknown }) => events.push(event),
    };
    try {
      const { requestSettingsTab, SETTINGS_TAB_EVENT } = await import(
        '@/lib/palette/settings-tab-request'
      );
      const { consumePendingSettingsTab } = await import(
        '@/lib/palette/consume-pending-settings-tab'
      );
      requestSettingsTab('profiles');
      expect(events.map((event) => [event.type, event.detail])).toEqual([
        [SETTINGS_TAB_EVENT, 'profiles'],
      ]);
      expect(consumePendingSettingsTab()).toBe('profiles');
      // Consumed once: a later plain Settings open keeps its own tab.
      expect(consumePendingSettingsTab()).toBeNull();
    } finally {
      globals.sessionStorage = previousStorage;
      globals.window = previousWindow;
    }
  });

  test('setup profile step opens Settings on Profiles & themes, not the form', () => {
    const checklist = structure('packages/client/src/components/SetupChecklist.tsx');
    expect(checklist.callArgs).toContain("requestSettingsTab('profiles')");
    expect(checklist.callArgs).toContain("openPanel('settings')");
    const panel = structure('plugins/preferences/components/SettingsPanel/use-settings-panel.tsx');
    expect(panel.callArgs).toContain('consumePendingSettingsTab()');
    const nav = structure('plugins/preferences/components/SettingsPanel/settings-nav-items.ts');
    expect(nav.stringProperties.label).toContain('Profiles & themes');
    expect(nav.comparisons).toContain("tab === 'profiles'");
  });
});
