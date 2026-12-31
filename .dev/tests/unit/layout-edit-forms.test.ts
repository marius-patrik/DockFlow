import { describe, expect, test } from 'bun:test';
import { filterSettingSections } from '@/lib/filter-setting-sections';
import { generatedFieldControlKind } from '@/lib/generated-field-control-kind';
import { groupThemeVariables } from '@/lib/group-theme-variables';
import { isTabSettingField } from '@/lib/is-tab-setting-field';
import { isTabThemeVariable } from '@/lib/is-tab-theme-variable';
import { SHELL_STYLE_DESCRIPTORS } from '@/lib/layout-edit-forms';
import { resolveEditModeRegion } from '@/lib/resolve-edit-mode-region';
import type { SettingSection } from '@/lib/settings';
import { SETTINGS_SCHEMA } from '@/lib/settings-schema';
import { parseShellLayout } from '@/lib/shell-layout';
import { tabBarPositionFromDrag } from '@/lib/tab-bar-position-from-drag';
import { tabSettingFields } from '@/lib/tab-setting-fields';
import type { ThemeVariable } from '@/lib/theme';
import { THEME_VARIABLES } from '@/lib/theme-registry';

const sections: SettingSection[] = [
  {
    id: 'appearance',
    title: 'Appearance',
    fields: [
      { key: 'appearance.tabStyle', label: 'Tab style', type: 'select', default: 'pill' },
      { key: 'appearance.sidebarWidth', label: 'Sidebar width', type: 'number', default: 300 },
    ],
  },
  {
    id: 'database',
    title: 'Database',
    fields: [
      {
        key: 'database.showInternalTables',
        label: 'Internal tables',
        type: 'boolean',
        default: false,
      },
    ],
  },
];

describe('layout edit generated forms', () => {
  test('tab fields come from the schema, database tables excluded', () => {
    expect(tabSettingFields(sections).map((f) => f.key)).toEqual(['appearance.tabStyle']);
    expect(isTabSettingField(sections[0]!.fields[1]!)).toBe(false);
  });

  test('settings search filters sections and fields', () => {
    const filtered = filterSettingSections(sections, 'sidebar');
    expect(filtered).toHaveLength(1);
    expect(filtered[0]!.fields.map((f) => f.key)).toEqual(['appearance.sidebarWidth']);
    expect(filterSettingSections(sections, '')).toBe(sections);
  });

  test('theme variables group and tab variables are selected', () => {
    const vars: ThemeVariable[] = [
      {
        name: '--tab-background',
        label: 'Tab background',
        group: 'Tabs',
        type: 'color',
        dark: '',
        light: '',
      },
      {
        name: '--background',
        label: 'Background',
        group: 'Core',
        type: 'color',
        dark: '',
        light: '',
      },
    ];
    expect(vars.filter(isTabThemeVariable)).toHaveLength(1);
    expect(groupThemeVariables(vars, 'core')[0]!.group).toBe('Core');
  });

  test('style descriptors cover every style property and round-trip', () => {
    expect(SHELL_STYLE_DESCRIPTORS.map((d) => d.key)).toContain('borderColor');
    const parsed = parseShellLayout({
      version: 8,
      regions: {
        titlebar: [],
        statusbar: [],
        sidebar: [
          {
            instanceId: 'x',
            elementId: 'account-menu',
            style: {
              margin: 4,
              borderWidth: 1,
              borderColor: 'red',
              gap: 2,
              fontSize: 13,
              fontWeight: 600,
            },
          },
        ],
      },
      hiddenRegions: ['sidebar'],
    });
    expect(parsed?.hiddenRegions).toEqual(['sidebar']);
    expect(parsed!.regions.sidebar[0]!.style).toMatchObject({ margin: 4, fontWeight: 600 });
  });
});

describe('layout edit guarantees', () => {
  test('sidebar stays rendered and expanded in edit mode, badge tells why', () => {
    expect(
      resolveEditModeRegion({ editMode: true, hidden: true, collapsed: true, zen: true }),
    ).toEqual({ rendered: true, expanded: true, badge: 'hidden' });
    expect(
      resolveEditModeRegion({ editMode: true, hidden: false, collapsed: true, zen: false }),
    ).toEqual({ rendered: true, expanded: true, badge: 'collapsed' });
    expect(
      resolveEditModeRegion({ editMode: true, hidden: false, collapsed: false, zen: true }),
    ).toEqual({ rendered: true, expanded: true, badge: 'zen' });
    // Exiting edit mode restores the exact persisted visibility.
    expect(
      resolveEditModeRegion({ editMode: false, hidden: true, collapsed: true, zen: false }),
    ).toEqual({ rendered: false, expanded: false, badge: null });
    expect(
      resolveEditModeRegion({ editMode: false, hidden: false, collapsed: false, zen: false }),
    ).toEqual({ rendered: true, expanded: true, badge: null });
  });

  test('tab bar drags to every edge; small drags stay a click', () => {
    expect(tabBarPositionFromDrag(0, 80)).toBe('bottom');
    expect(tabBarPositionFromDrag(0, -80)).toBe('top');
    expect(tabBarPositionFromDrag(120, 10)).toBe('right');
    expect(tabBarPositionFromDrag(-120, 10)).toBe('left');
    expect(tabBarPositionFromDrag(20, 20)).toBeNull();
    expect(tabBarPositionFromDrag(0, 48)).toBeNull();
  });

  test('generated forms cover every real schema field and theme variable', () => {
    const fields = SETTINGS_SCHEMA.sections.flatMap((section) => section.fields);
    expect(fields.length).toBe(483);
    expect(new Set(fields.map((field) => field.key)).size).toBe(483);
    const kinds = new Set(fields.map((field) => generatedFieldControlKind(field)));
    expect([...kinds].sort()).toEqual([
      'boolean',
      'color',
      'multiselect',
      'number',
      'select',
      'text',
      'textarea',
    ]);
    // Every field is reachable through search by its own key.
    for (const field of fields) {
      const found = filterSettingSections(SETTINGS_SCHEMA.sections, field.key);
      expect(found.some((s) => s.fields.some((f) => f.key === field.key))).toBe(true);
    }
    const groups = groupThemeVariables(THEME_VARIABLES, '');
    expect(groups.reduce((sum, g) => sum + g.variables.length, 0)).toBe(THEME_VARIABLES.length);
    expect(THEME_VARIABLES.filter(isTabThemeVariable).length).toBeGreaterThan(0);
  });

  test('tab inspector selection is word-based: camelCase tabs in, tables out', () => {
    const field = (key: string) => ({ key, label: key, type: 'boolean' as const, default: false });
    for (const key of [
      'workbench.editor.showTabs',
      'editor.previewTabs',
      'editor.previewTabItalic',
      'editor.pinnedTabSizing',
      'editor.wrapTabs',
      'appearance.tabBarPosition',
      'terminal.integrated.tabs.enabled',
    ]) {
      expect(isTabSettingField(field(key))).toBe(true);
    }
    for (const key of [
      'database.showInternalTables',
      'appearance.tableDensity',
      'general.tabletMode',
      'appearance.sidebarWidth',
    ]) {
      expect(isTabSettingField(field(key))).toBe(false);
    }
    const variable = (name: string, group = 'Core'): ThemeVariable => ({
      name,
      label: name,
      group,
      type: 'color',
      dark: '',
      light: '',
    });
    expect(isTabThemeVariable(variable('--tab-max-width'))).toBe(true);
    expect(isTabThemeVariable(variable('--font-tabs', 'Typography'))).toBe(true);
    expect(isTabThemeVariable(variable('--table-row-height'))).toBe(false);
  });

  test('every real tab setting in the schema reaches the tab inspector', () => {
    expect(tabSettingFields(SETTINGS_SCHEMA.sections).map((f) => f.key)).toEqual([
      'workbench.editor.showTabs',
      'appearance.tabDisplay',
      'appearance.tabCloseVisibility',
      'appearance.tabStyle',
      'appearance.tabPlusAlignment',
      'appearance.tabBarPosition',
      'appearance.tabBarVisibility',
      'editor.tabSize',
      'editor.previewTabs',
      'editor.previewTabItalic',
      'editor.pinnedTabSizing',
      'editor.tabSizing',
      'editor.wrapTabs',
      'editor.tabHeight',
      'terminal.tabTitle',
      'terminal.integrated.tabs.enabled',
      'browser.tabGroups',
      'browser.tabGroupDefaultColor',
    ]);
  });
});
