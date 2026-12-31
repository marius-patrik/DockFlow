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
    expect(buildPanelDeepLink('appearance', 'http://127.0.0.1:5173')).toBe(
      'http://127.0.0.1:5173/link/ui.openPanel?panelId=appearance',
    );
    expect(buildPanelDeepLink('appearance', 'https://other.example')).toBe(
      'https://other.example/link/ui.openPanel?panelId=appearance',
    );
  });

  test('editor tabs and unknown ids mint no link', () => {
    expect(buildPanelDeepLink('editor:packages/client/src/app.ts', 'https://h.example')).toBeNull();
    expect(buildPanelDeepLink('not-a-panel', 'https://h.example')).toBeNull();
    expect(buildPanelDeepLink('', 'https://h.example')).toBeNull();
  });
});
