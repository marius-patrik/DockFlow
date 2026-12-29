import { describe, expect, test } from 'bun:test';
import { PANEL_IDS } from '../../../packages/client/src/lib/layout/panel-ids';
import { PANEL_CATALOGUE } from '../../../packages/server/src/mcp/panel-catalogue';

describe('MCP panel catalogue', () => {
  test('offers exactly the registered panels to agents', () => {
    expect(PANEL_CATALOGUE.map((panel) => panel.id).sort()).toEqual([...PANEL_IDS].sort());
    for (const panel of PANEL_CATALOGUE) expect(panel.title.length).toBeGreaterThan(0);
  });
});
