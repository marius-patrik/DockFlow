import { describe, expect, test } from 'bun:test';
import { resolveEditorSettingsOptions } from '@dockflow/plugin-code/functions/editor-options/resolve-editor-settings-options';
import { migrateSettingKeys } from '@/lib/migrate-setting-keys';
import { parseYaml } from '@/lib/parse-yaml';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import {
  defaultShellLayout,
  findShellElementInstance,
  isShellRegionHidden,
  shellRegionForLocation,
  withShellElementLocation,
} from '@/lib/shell-layout';
import { tilingLayoutToApply } from '@/lib/window-manager/tiling-setting';
import schemaYaml from '../../../settings.yaml';

const schema = parseYaml(schemaYaml) as {
  sections: { id: string; fields: { key: string; default: unknown }[] }[];
};
const fields = new Map(
  schema.sections.flatMap((section) => section.fields.map((field) => [field.key, field])),
);

// Keys that were defined only in the stale settings.json duplicate (or
// read by code with no schema field, so the Settings UI could never
// set them and mergeWithDefaults dropped stored values).
const WIRED_KEYS = [
  'general.windowFocusMode',
  'general.windowAutoRaiseDelayMs',
  'general.appVersionFormat',
  'appearance.tabBarPosition',
  'editor.wordWrapColumn',
  'editor.wrappingIndent',
  'editor.lineNumbers',
  'editor.glyphMargin',
  'editor.overviewRuler',
  'editor.renderLineHighlight',
  'editor.cursorWidth',
  'editor.minimapSide',
  'editor.minimapScale',
  'editor.minimapShowSlider',
  'editor.unicodeHighlightInvisible',
  'editor.guidesBracketPairsHorizontal',
  'editor.scrollBeyondLastColumn',
  'editor.dragAndDrop',
  'terminal.integrated.tabs.enabled',
];

describe('settings dead keys group A', () => {
  test('every wired key is in the schema with a matching default', () => {
    for (const key of WIRED_KEYS) {
      expect(fields.has(key)).toBe(true);
      expect(SETTING_DEFAULTS[key]).toEqual(fields.get(key)?.default);
    }
  });

  test('editor.wordWrap is a select and legacy booleans migrate', () => {
    expect(fields.get('editor.wordWrap')?.default).toBe('on');
    expect(migrateSettingKeys({ 'editor.wordWrap': false })).toEqual({
      'editor.wordWrap': 'off',
    });
    expect(migrateSettingKeys({ 'editor.wordWrap': true })).toEqual({
      'editor.wordWrap': 'on',
    });
    const current = { 'editor.wordWrap': 'bounded' };
    expect(migrateSettingKeys(current)).toBe(current);
    expect(resolveEditorSettingsOptions({ 'editor.wordWrap': 'bounded' }).wordWrap).toBe('bounded');
  });

  test('general.tilingLayout offers every tiling layout and re-tiles on change only', () => {
    const tiling = schema.sections
      .flatMap((section) => section.fields)
      .find((field) => field.key === 'general.tilingLayout') as
      | { options?: { value: string }[] }
      | undefined;
    expect(tiling?.options?.map((option) => option.value)).toEqual([
      'columns',
      'rows',
      'grid',
      'main-stack',
      'main-bottom',
      'center-main',
      'bsp',
      'spiral',
      'monocle',
    ]);
    // Startup / write-back: unchanged or already applied -> no re-tile.
    expect(tilingLayoutToApply('grid', 'grid', 'columns')).toBeNull();
    expect(tilingLayoutToApply('grid', 'columns', 'columns')).toBeNull();
    expect(tilingLayoutToApply('grid', 'junk', 'grid')).toBeNull();
    // A real edit re-tiles.
    expect(tilingLayoutToApply('grid', 'spiral', 'grid')).toBe('spiral');
  });

  test('location settings move elements in a customised shell layout', () => {
    const config = defaultShellLayout();
    expect(findShellElementInstance(config, 'secondary-panel-toggle')?.region).toBe('statusbar');
    const moved = withShellElementLocation(config, 'secondary-panel-toggle', 'titlebar');
    expect(findShellElementInstance(moved, 'secondary-panel-toggle')?.region).toBe('titlebar');
    // Moving into the hidden titlebar unhides it so the move is visible.
    expect(isShellRegionHidden(moved, 'titlebar')).toBe(false);
    // Original untouched (pure).
    expect(findShellElementInstance(config, 'secondary-panel-toggle')?.region).toBe('statusbar');
    const removed = withShellElementLocation(moved, 'secondary-panel-toggle', null);
    expect(findShellElementInstance(removed, 'secondary-panel-toggle')).toBeNull();
    // Re-adding a removed element places it again.
    const readded = withShellElementLocation(removed, 'settings-button', 'statusbar');
    expect(findShellElementInstance(readded, 'settings-button')?.region).toBe('statusbar');
    expect(shellRegionForLocation('header')).toBe('titlebar');
    expect(shellRegionForLocation('account')).toBeNull();
    expect(shellRegionForLocation('hidden')).toBeNull();
    expect(shellRegionForLocation('activity-bar')).toBeNull();
  });
});
