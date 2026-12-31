import { describe, expect, test } from 'bun:test';
import { PANEL_CATALOGUE, PANEL_IDS } from '@dockflow/lib/panel-ids';
import { codiconName } from '../../../packages/client/src/lib/icon-pack/codicon-name';
import { PRODUCT_ICON_PANELS } from '../../../packages/client/src/lib/icon-pack/product-icon-panels';
import { PANEL_CATALOGUE as MCP_CATALOGUE } from '../../../packages/server/src/mcp/panel-catalogue';

// #1730: 19 hand panel enumerations, at least 6 diverged. The
// catalogue in @dockflow/lib/panel-ids is the one definition; these
// projections derive from it.
describe('panel catalogue derivations (#1730)', () => {
  test('PANEL_IDS and MCP catalogue derive from the canonical catalogue in order', () => {
    expect(PANEL_IDS).toEqual(PANEL_CATALOGUE.map((panel) => panel.id));
    expect(MCP_CATALOGUE).toBe(PANEL_CATALOGUE);
    expect(new Set(PANEL_IDS).size).toBe(PANEL_IDS.length);
    for (const panel of PANEL_CATALOGUE) expect(panel.title.length).toBeGreaterThan(0);
  });

  test('product-icon mappings target real panels', () => {
    for (const panelId of Object.values(PRODUCT_ICON_PANELS)) {
      expect(PANEL_IDS).toContain(panelId);
    }
    expect(PRODUCT_ICON_PANELS.graph).toBe('flow');
    expect(PRODUCT_ICON_PANELS.github).toBe('github');
  });

  test('every default panel icon name has a codicon glyph', () => {
    // layout panel's icon was the missing one (fell back to symbol-misc).
    expect(codiconName('layout-dashboard')).toBe('layout');
  });
});
