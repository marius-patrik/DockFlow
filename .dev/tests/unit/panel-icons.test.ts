import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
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
    expect(Object.keys(PANEL_ICONS).sort()).toEqual([...PANEL_IDS].sort());
    for (const panelId of PANEL_IDS) {
      const html = renderToString(createElement(PANEL_ICONS[panelId]));
      expect(html, panelId).toContain('<svg');
    }
  });
  test('no panel icon borrows another icon animated glyph', () => {
    // Regression (verdict group B): presentation/table/circuit-board/
    // music/clapperboard were registered as lazyAnimatedIcon('Workflow',
    // ...), so Slide/Sheet/PCB/Music/Video tabs and picker rows all
    // rendered the Workflow glyph once the animated chunk loaded. The
    // animated lookup name must be the icon's own name (its display
    // name); names absent from the animated set keep their static glyph.
    const source = readFileSync(
      path.join(import.meta.dir, '../../../packages/client/src/components/panel-icons.tsx'),
      'utf8',
    );
    const registrations = [
      ...source.matchAll(/lazyAnimatedIcon\('([^']+)',\s*[A-Za-z0-9_]+,\s*'([^']+)'\)/g),
    ];
    expect(registrations.length).toBeGreaterThan(0);
    for (const [, lookupName, displayName] of registrations) {
      expect(lookupName, displayName).toBe(displayName);
    }
    // And no two registrations share one animated lookup name.
    const lookupNames = registrations.map((match) => match[1]);
    expect(new Set(lookupNames).size).toBe(lookupNames.length);
  });
});
