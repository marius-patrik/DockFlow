import { describe, expect, test } from 'bun:test';
import { buildViewActions } from '../../../packages/client/src/components/context-menu/scoped-action-lists';
import { featureReachabilityOrphans } from '../../../packages/client/src/lib/feature-reachability/feature-reachability-orphans';
import { PANEL_IDS } from '../../../packages/client/src/lib/layout/panel-ids';
import { panelSearchAliases } from '../../../packages/client/src/lib/palette/panel-search-aliases';
import { buildSettingContextActions } from '../../../packages/client/src/lib/settings/build-setting-context-actions';
import { SETTINGS_SCHEMA } from '../../../packages/client/src/lib/settings-schema';
import { settingSearchHaystack } from '../../../packages/client/src/lib/settings-search/setting-search-haystack';

// UX §2: every feature reachable three ways — visible UI, command
// palette, context menu — with zero orphans. Panels: visible UI is
// the new-tab menu + menubar Panels submenu (both render PANEL_IDS),
// palette is the alias haystack, context menu is View → Panels.
// Settings: visible UI is the schema-driven form row, palette is the
// synonym haystack, context menu is the setting-row actions.
describe('feature reachability (UX §2)', () => {
  test('audit names the missing legs per feature', () => {
    expect(
      featureReachabilityOrphans([
        { id: 'a', visibleUi: true, palette: true, contextMenu: true },
        { id: 'b', visibleUi: true, palette: false, contextMenu: false },
      ]),
    ).toEqual([{ id: 'b', missing: ['palette', 'contextMenu'] }]);
  });

  test('every panel is reachable three ways', () => {
    const contextPanelIds = new Set(
      (buildViewActions(() => {}).find((action) => action.id === 'view.panels')?.submenu ?? []).map(
        (action) => action.id.replace('view.panel.', ''),
      ),
    );
    const entries = PANEL_IDS.map((id) => ({
      id,
      visibleUi: true,
      palette: panelSearchAliases(id).trim().length > 0,
      contextMenu: contextPanelIds.has(id),
    }));
    expect(featureReachabilityOrphans(entries)).toEqual([]);
    expect(entries.map((entry) => entry.id)).toEqual([...PANEL_IDS]);
    expect(contextPanelIds.size).toBe(PANEL_IDS.length);
  });

  test('every setting is reachable three ways', () => {
    const entries = SETTINGS_SCHEMA.sections.flatMap((section) =>
      section.fields.map((field) => {
        const actions = buildSettingContextActions({
          key: field.key,
          modified: true,
          resetLabel: 'Reset',
          alreadyDefaultLabel: 'Already default',
          copyKeyLabel: 'Copy key',
          onReset: () => {},
          onCopyKey: () => {},
        });
        return {
          id: field.key,
          visibleUi: field.label.trim().length > 0,
          palette: settingSearchHaystack(field, section).trim().length > 0,
          contextMenu:
            actions.length === 2 && actions.every((action) => action.label.trim().length > 0),
        };
      }),
    );
    expect(featureReachabilityOrphans(entries)).toEqual([]);
    expect(entries.length).toBe(472);
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(472);
  });

  test('setting reset explains itself when already at the default', () => {
    const [reset, copy] = buildSettingContextActions({
      key: 'general.switcherRecents',
      modified: false,
      resetLabel: 'Reset to default',
      alreadyDefaultLabel: 'Already at the default value',
      copyKeyLabel: 'Copy setting key',
      onReset: () => {},
      onCopyKey: () => {},
    });
    expect(reset?.disabled).toBe(true);
    expect(reset?.disabledReason).toBe('Already at the default value');
    expect(copy?.disabled).toBeUndefined();
  });
});
