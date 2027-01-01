import { describe, expect, test } from 'bun:test';
import { buildPanelDeepLink } from '@/lib/deep-links/build-panel-deep-link';
import { parseDockflowLink } from '@/lib/deep-links/parse-dockflow-link';
import { PANEL_IDS } from '@/lib/layout/panel-ids';

describe('panel copy-link affordance (PLAN row 26)', () => {
  test('every registered panel builds a current-host link that round-trips', () => {
    for (const panelId of PANEL_IDS) {
      const link = buildPanelDeepLink(panelId, 'https://desktop.example:8443');
      expect(link).toBe(`https://desktop.example:8443/link/ui.openPanel?panelId=${panelId}`);
      expect(parseDockflowLink(link as string)).toEqual({
        path: 'ui.openPanel',
        input: { panelId },
        form: 'https',
      });
    }
  });

  test('the copied link carries the serving origin, not a hardcoded host', () => {
    expect(buildPanelDeepLink('settings', 'http://127.0.0.1:5173')).toBe(
      'http://127.0.0.1:5173/link/ui.openPanel?panelId=settings',
    );
    expect(buildPanelDeepLink('settings', 'https://other.example')).toBe(
      'https://other.example/link/ui.openPanel?panelId=settings',
    );
  });

  test('editor tabs and unknown ids mint no link', () => {
    expect(buildPanelDeepLink('editor:packages/client/src/app.ts', 'https://h.example')).toBeNull();
    expect(buildPanelDeepLink('not-a-panel', 'https://h.example')).toBeNull();
    expect(buildPanelDeepLink('', 'https://h.example')).toBeNull();
    // Appearance and the Layout editor are views of the one Settings
    // app, not registered panels, so no new link is minted for them
    // (legacy links still restore into Preferences).
    expect(buildPanelDeepLink('appearance', 'https://h.example')).toBeNull();
    expect(buildPanelDeepLink('layout', 'https://h.example')).toBeNull();
  });
});
