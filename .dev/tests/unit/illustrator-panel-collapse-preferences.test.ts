import { describe, expect, test } from 'bun:test';
import { defaultVectorPreferences } from '@dockflow/plugin-vector/functions/illustrator/default-vector-preferences';
import { resolveVectorPanelCollapse } from '../../../plugins/vector/functions/illustrator/resolve-vector-panel-collapse';
import type { VectorPreferences } from '../../../plugins/vector/functions/illustrator/workspace';

const prefsWith = (autoCollapsePanels: boolean): VectorPreferences => {
  const prefs = defaultVectorPreferences();
  return { ...prefs, userInterface: { ...prefs.userInterface, autoCollapsePanels } };
};

describe('vector User Interface auto-collapse preference (§23)', () => {
  test('catalogue default is off and reproduces the stock always-open sidebar', () => {
    const prefs = defaultVectorPreferences();
    expect(prefs.userInterface.autoCollapsePanels).toBe(false);
    expect(
      resolveVectorPanelCollapse(
        prefs,
        { activeTab: 'layers', collapsed: false },
        {
          type: 'tab-click',
          tab: 'layers',
        },
      ),
    ).toEqual({ activeTab: 'layers', collapsed: false });
    expect(
      resolveVectorPanelCollapse(
        prefs,
        { activeTab: 'layers', collapsed: false },
        {
          type: 'tab-click',
          tab: 'type',
        },
      ),
    ).toEqual({ activeTab: 'type', collapsed: false });
    expect(
      resolveVectorPanelCollapse(
        prefs,
        { activeTab: 'layers', collapsed: true },
        {
          type: 'click-away',
        },
      ),
    ).toEqual({ activeTab: 'layers', collapsed: false });
  });

  test('on: clicking the active tab toggles, another tab switches and opens', () => {
    const prefs = prefsWith(true);
    const collapsed = resolveVectorPanelCollapse(
      prefs,
      { activeTab: 'layers', collapsed: false },
      { type: 'tab-click', tab: 'layers' },
    );
    expect(collapsed).toEqual({ activeTab: 'layers', collapsed: true });
    expect(
      resolveVectorPanelCollapse(prefs, collapsed, { type: 'tab-click', tab: 'layers' }),
    ).toEqual({ activeTab: 'layers', collapsed: false });
    expect(
      resolveVectorPanelCollapse(prefs, collapsed, { type: 'tab-click', tab: 'type' }),
    ).toEqual({
      activeTab: 'type',
      collapsed: false,
    });
  });

  test('on: clicking away collapses to the tab strip, keeping the active tab', () => {
    const prefs = prefsWith(true);
    expect(
      resolveVectorPanelCollapse(
        prefs,
        { activeTab: 'export', collapsed: false },
        {
          type: 'click-away',
        },
      ),
    ).toEqual({ activeTab: 'export', collapsed: true });
    expect(
      resolveVectorPanelCollapse(
        prefs,
        { activeTab: 'export', collapsed: true },
        {
          type: 'click-away',
        },
      ),
    ).toEqual({ activeTab: 'export', collapsed: true });
  });

  test('corrupt non-boolean value falls back to the stock sidebar', () => {
    const prefs = prefsWith('yes' as unknown as boolean);
    expect(
      resolveVectorPanelCollapse(
        prefs,
        { activeTab: 'layers', collapsed: false },
        {
          type: 'click-away',
        },
      ),
    ).toEqual({ activeTab: 'layers', collapsed: false });
    expect(
      resolveVectorPanelCollapse(
        prefs,
        { activeTab: 'layers', collapsed: false },
        {
          type: 'tab-click',
          tab: 'layers',
        },
      ),
    ).toEqual({ activeTab: 'layers', collapsed: false });
  });
});
