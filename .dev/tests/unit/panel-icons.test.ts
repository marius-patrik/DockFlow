import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { PANEL_ICONS } from '../../../packages/client/src/components/panel-icons';
import { PANEL_IDS } from '../../../packages/lib/src/panel-ids';

/**
 * Regression: `problems` defaulted to `circle-alert`, which existed in
 * the STATIC pack but not ANIMATED, so PanelIcon(problems) rendered an
 * undefined component and crashed the shell (e2e Explorer/palette
 * never opened). Every panel icon must render a real glyph — asserted
 * by rendering, not by pinning the pack source (PLAN row 3).
 */
describe('panel icons', () => {
  test('every registered panel has an icon that renders a glyph', () => {
    // Key exhaustiveness is type-enforced: PANEL_ICONS is Record<PanelId, …>.
    for (const panelId of PANEL_IDS) {
      const html = renderToString(createElement(PANEL_ICONS[panelId]));
      expect(html, panelId).toContain('<svg');
    }
  });
});
