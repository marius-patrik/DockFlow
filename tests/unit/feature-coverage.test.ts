import { describe, expect, test } from 'bun:test';
import {
  buildAppActions,
  buildViewActions,
} from '../../src/components/context-menu/scoped-action-lists';
import { buildPanelMenuActions } from '../../src/lib/discoverability/build-panel-menu-actions';
import { featureCoverageOrphans } from '../../src/lib/discoverability/feature-coverage-orphans';
import { PANEL_IDS } from '../../src/lib/layout/panel-ids';
import { paletteCoverageOrphans } from '../../src/lib/palette/palette-coverage-orphans';
import { panelSearchAliases } from '../../src/lib/palette/panel-search-aliases';
import { SETTINGS_SCHEMA } from '../../src/lib/settings-schema';
import { settingSearchHaystack } from '../../src/lib/settings-search/setting-search-haystack';

// UX §2: every feature reachable three ways — visible UI, command
// palette, context menu — with zero orphans. Panels render through the
// one shared Panels submenu builder on both menu legs; settings fields
// render in Preferences (visible), search by haystack (palette) and are
// reached from the context menu's App → Preferences entry.
describe('featureCoverageOrphans (UX §2 three ways)', () => {
  test('a feature missing any leg, or duplicated, is an orphan', () => {
    expect(
      featureCoverageOrphans([
        { id: 'a', visible: true, palette: true, contextMenu: true },
        { id: 'b', visible: true, palette: true, contextMenu: false },
        { id: 'c', visible: false, palette: true, contextMenu: true },
        { id: 'a', visible: true, palette: true, contextMenu: true },
      ]),
    ).toEqual(['b', 'c', 'a']);
  });

  test('every registered panel is reachable all three ways', () => {
    const opened: string[] = [];
    const menu = buildPanelMenuActions({
      panelIds: PANEL_IDS,
      title: (id) => id,
      open: (id) => opened.push(id),
      activeId: PANEL_IDS[0],
    });
    // Visible leg: the View menubar renders this builder's list.
    // Context leg: the real context-menu View section, built by
    // buildViewActions, carries the same Panels submenu.
    const menuIds = new Set(menu.map((action) => action.id.replace('view.panel.', '')));
    const contextPanels = buildViewActions(() => {}).find((action) => action.id === 'view.panels');
    const contextIds = new Set(
      (contextPanels?.submenu ?? []).map((action) => action.id.replace('view.panel.', '')),
    );
    const paletteOrphans = new Set(
      paletteCoverageOrphans(
        PANEL_IDS.map((id) => ({ id, label: id, aliases: panelSearchAliases(id) })),
      ),
    );
    const entries = PANEL_IDS.map((id) => ({
      id,
      visible: menuIds.has(id),
      palette: !paletteOrphans.has(id),
      contextMenu: contextIds.has(id),
    }));
    expect(featureCoverageOrphans(entries)).toEqual([]);
    expect(entries.length).toBeGreaterThanOrEqual(24);
    // Selecting a menu entry opens exactly that panel; the active
    // panel is the checked one.
    menu[1]?.onSelect?.();
    expect(opened).toEqual([PANEL_IDS[1]]);
    expect(menu.filter((action) => action.checked).map((action) => action.id)).toEqual([
      `view.panel.${PANEL_IDS[0]}`,
    ]);
  });

  test('every settings field is reachable all three ways', () => {
    const fields = SETTINGS_SCHEMA.sections.flatMap((section) =>
      section.fields.map((field) => ({ field, section })),
    );
    const paletteOrphans = new Set(
      paletteCoverageOrphans(
        fields.map(({ field, section }) => ({
          id: field.key,
          label: field.label,
          aliases: settingSearchHaystack(field, section),
        })),
      ),
    );
    const entries = fields.map(({ field }) => ({
      id: field.key,
      // Rendered as a labelled control in Preferences/Appearance.
      visible: field.label.trim().length > 0,
      palette: !paletteOrphans.has(field.key),
      // Context menu App section opens Preferences, where the field lives.
      contextMenu: buildAppActions(() => {}).some((action) => action.id === 'app.settings'),
    }));
    expect(featureCoverageOrphans(entries)).toEqual([]);
    expect(entries.length).toBeGreaterThan(100);
  });
});
