import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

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
    const checklist = read('packages/client/src/components/SetupChecklist.tsx');
    expect(checklist).toContain("requestSettingsTab('profiles')");
    expect(checklist).toContain("openPanel('settings')");
    const panel = read('packages/client/src/panels/SettingsPanel/use-settings-panel.tsx');
    expect(panel).toContain('consumePendingSettingsTab()');
    const nav = read('packages/client/src/panels/SettingsPanel/settings-nav-items.ts');
    expect(nav).toContain("label: 'Profiles & themes'");
    expect(nav).toContain("tab === 'profiles'");
  });
});
