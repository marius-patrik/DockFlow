import { describe, expect, test } from 'bun:test';
import { migrateSettingKeys } from '@/lib/migrate-setting-keys';
import { parseYaml } from '@/lib/parse-yaml';
import { SETTING_KEY_ALIASES } from '@/lib/setting-key-aliases';
import { parseProfileFolder, parseProfileState } from '@/lib/theme-stack';
import schemaJsonYaml from '../../../settings.yaml';

const schemaJson: any = parseYaml(schemaJsonYaml);

describe('migrateSettingKeys', () => {
  test('alias fills the current key and is dropped', () => {
    expect(migrateSettingKeys({ 'general.pinnedDockLabels': true })).toEqual({
      'general.activityBarLabels': true,
    });
    expect(migrateSettingKeys({ 'pdf.defaultZoom': 'fit-page' })).toEqual({
      'document.pdfDefaultZoom': 'fit-page',
    });
  });

  test('explicit current value wins over the alias', () => {
    expect(
      migrateSettingKeys({
        'general.pinnedActivityBarSide': 'right',
        'general.activityBarSide': 'left',
      }),
    ).toEqual({ 'general.activityBarSide': 'left' });
  });

  test('records without aliases pass through by reference', () => {
    const values = { 'general.language': 'cs' };
    expect(migrateSettingKeys(values)).toBe(values);
  });

  test('profile layer documents normalise aliases before the managed filter', () => {
    const folder = parseProfileFolder({
      manifest: { id: 'legacy', label: 'Legacy' },
      layers: {
        layout: {
          label: 'Layout',
          settings: { 'general.pinnedActivityBarSide': 'right' },
        },
      },
    });
    expect(folder?.layers.layout?.settings).toEqual({
      'general.activityBarSide': 'right',
    });
  });

  test('per-profile snapshots and base normalise aliases', () => {
    const state = parseProfileState({
      activeProfileId: 'vscode',
      stack: [],
      userProfiles: [],
      base: { 'general.pinnedDockLabels': true },
      settingsByProfile: { vscode: { 'pdf.invertInDarkMode': true } },
    });
    expect(state.base).toEqual({ 'general.activityBarLabels': true });
    expect(state.settingsByProfile.vscode).toEqual({
      'document.pdfInvertInDarkMode': true,
    });
  });
});

describe('settings.yaml schema', () => {
  const sections = (
    schemaJson as {
      sections: {
        id: string;
        fields: { key: string; description?: string; options?: { value: string }[] }[];
      }[];
    }
  ).sections;
  const fields = sections.flatMap((section) => section.fields);

  test('keys are unique and every field is described', () => {
    expect(new Set(fields.map((field) => field.key)).size).toBe(fields.length);
    for (const field of fields) expect(field.description).toBeTruthy();
  });

  test('no schema field uses a retired alias name', () => {
    for (const field of fields) expect(SETTING_KEY_ALIASES[field.key]).toBeUndefined();
  });

  test('start panel options derive from the panel catalogue (#1730)', async () => {
    // settings.yaml no longer hand-lists the options (they had drifted:
    // stale chat/editor, six panels missing); settings-schema derives
    // them from PANEL_CATALOGUE, so the schema is what is asserted.
    const { ALL_FIELDS } = await import('@/lib/settings-schema');
    const { PANEL_IDS } = await import('@dockflow/lib/panel-ids');
    const startPanel = ALL_FIELDS.find((field) => field.key === 'general.startPanel');
    const values = startPanel?.options?.map((option) => option.value) ?? [];
    expect(values).toEqual(['none', ...PANEL_IDS]);
    const yamlField = fields.find((field) => field.key === 'general.startPanel');
    expect(yamlField?.options).toBeUndefined();
  });
});
