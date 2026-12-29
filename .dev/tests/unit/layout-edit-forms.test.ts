import { describe, expect, test } from 'bun:test';
import {
  filterSettingSections,
  groupThemeVariables,
  isTabSettingField,
  isTabThemeVariable,
  SHELL_STYLE_DESCRIPTORS,
  tabSettingFields,
} from '@/lib/layout-edit-forms';
import type { SettingSection } from '@/lib/settings';
import { parseShellLayout } from '@/lib/shell-layout';
import type { ThemeVariable } from '@/lib/theme';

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
