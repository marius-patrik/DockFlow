/**
 * Generated-form descriptors for shell layout edit mode: the editor's
 * forms are derived from the settings schema and theme registry, so
 * every field/variable the schema allows is editable interactively and
 * new schema entries appear without editor code changes.
 * Contract: .agents/notes/requirements/layout-edit-everything.md
 */
import type { SettingField, SettingSection } from '@/lib/settings';
import type { ShellElementStyle } from '@/lib/shell-layout';
import type { ThemeVariable } from '@/lib/theme';

/** Sentinel selection id for the Dockview tab bar (not a shell instance). */
export const TAB_BAR_SELECTION_ID = '__tab-bar__';

/**
 * Words in a settings key / theme variable name, split on separators
 * and camelCase humps: `workbench.editor.showTabs` is
 * [workbench, editor, show, tabs] and `--tab-max-width` is
 * [tab, max, width]. Word matching keeps `table`/`tablet` out of the
 * tab-bar inspector while camelCase tab fields stay in.
 */
function nameWords(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function hasTabWord(name: string): boolean {
  return nameWords(name).some((word) => word === 'tab' || word === 'tabs' || word === 'tabbar');
}

/** Every settings field that shapes the tab bar / tabs. */
export function isTabSettingField(field: SettingField): boolean {
  return hasTabWord(field.key) && !field.key.startsWith('database.');
}

export function tabSettingFields(sections: SettingSection[]): SettingField[] {
  return sections.flatMap((section) => section.fields).filter(isTabSettingField);
}

/** Theme variables that shape the tab bar: Tabs group + tab geometry. */
export function isTabThemeVariable(variable: ThemeVariable): boolean {
  return variable.group === 'Tabs' || hasTabWord(variable.name);
}

export function matchesSearch(query: string, parts: (string | undefined)[]): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return parts.some((part) => part?.toLowerCase().includes(needle));
}

export function filterSettingSections(sections: SettingSection[], query: string): SettingSection[] {
  if (!query.trim()) return sections;
  return sections
    .map((section) => ({
      ...section,
      fields: section.fields.filter((field) =>
        matchesSearch(query, [field.label, field.key, field.description, section.title]),
      ),
    }))
    .filter((section) => section.fields.length > 0);
}

export function groupThemeVariables(
  variables: ThemeVariable[],
  query: string,
): { group: string; variables: ThemeVariable[] }[] {
  const groups = new Map<string, ThemeVariable[]>();
  for (const variable of variables) {
    if (!matchesSearch(query, [variable.label, variable.name, variable.group])) continue;
    const list = groups.get(variable.group) ?? [];
    list.push(variable);
    groups.set(variable.group, list);
  }
  return [...groups.entries()].map(([group, vars]) => ({ group, variables: vars }));
}

export interface ShellStyleDescriptor {
  key: keyof ShellElementStyle;
  label: string;
  kind: 'number' | 'color' | 'boolean';
  min?: number;
  max?: number;
  step?: number;
  /** Value that means "unset" (cleared from the stored style). */
  unsetValue?: number;
}

/** Every per-instance style property the layout schema allows. */
export const SHELL_STYLE_DESCRIPTORS: ShellStyleDescriptor[] = [
  { key: 'background', label: 'Background', kind: 'color' },
  { key: 'padding', label: 'Padding', kind: 'number', min: 0, max: 32, step: 1, unsetValue: 0 },
  { key: 'margin', label: 'Margin', kind: 'number', min: 0, max: 32, step: 1, unsetValue: 0 },
  { key: 'radius', label: 'Radius', kind: 'number', min: 0, max: 32, step: 1, unsetValue: 0 },
  {
    key: 'borderWidth',
    label: 'Border width',
    kind: 'number',
    min: 0,
    max: 8,
    step: 0.5,
    unsetValue: 0,
  },
  { key: 'borderColor', label: 'Border colour', kind: 'color' },
  { key: 'gap', label: 'Gap', kind: 'number', min: 0, max: 32, step: 1, unsetValue: 0 },
  {
    key: 'fontSize',
    label: 'Font size',
    kind: 'number',
    min: 0,
    max: 32,
    step: 1,
    unsetValue: 0,
  },
  {
    key: 'fontWeight',
    label: 'Font weight',
    kind: 'number',
    min: 0,
    max: 900,
    step: 50,
    unsetValue: 0,
  },
  { key: 'opacity', label: 'Opacity', kind: 'number', min: 0.1, max: 1, step: 0.05, unsetValue: 1 },
  { key: 'marginAuto', label: 'Push to end (margin auto)', kind: 'boolean' },
];

/** Control kind a generated settings form renders for a schema field. */
export type GeneratedFieldControlKind =
  'boolean' | 'select' | 'multiselect' | 'color' | 'number' | 'textarea' | 'text';

export function generatedFieldControlKind(field: SettingField): GeneratedFieldControlKind {
  if (field.type === 'boolean') return 'boolean';
  if (field.type === 'select' && field.options) return 'select';
  if (field.type === 'multiselect' && field.options) return 'multiselect';
  if (field.type === 'color') return 'color';
  if (field.type === 'number' || field.type === 'slider') return 'number';
  if (field.type === 'textarea') return 'textarea';
  return 'text';
}

/**
 * Dragging the tab bar in edit mode: a decisive drag toward an edge
 * moves it there (appearance.tabBarPosition); anything smaller is a
 * plain click that just selects it.
 */
export function tabBarPositionFromDrag(
  dx: number,
  dy: number,
): 'top' | 'bottom' | 'left' | 'right' | null {
  if (Math.abs(dy) > 48 && Math.abs(dy) >= Math.abs(dx)) return dy > 0 ? 'bottom' : 'top';
  if (Math.abs(dx) > 64) return dx > 0 ? 'right' : 'left';
  return null;
}

export interface EditModeRegionState {
  rendered: boolean;
  expanded: boolean;
  /** Why the region would normally be absent, shown as a badge. */
  badge: 'hidden' | 'collapsed' | 'zen' | null;
}

/**
 * Edit mode guarantee: every region renders expanded and selectable
 * regardless of zen mode, hidden regions or collapsed state; that
 * state is a badge, never removal. Outside edit mode the persisted
 * visibility applies exactly, so exiting restores it untouched.
 */
export function resolveEditModeRegion(input: {
  editMode: boolean;
  hidden: boolean;
  collapsed: boolean;
  zen: boolean;
}): EditModeRegionState {
  if (!input.editMode) {
    return {
      rendered: !input.hidden && !input.zen,
      expanded: !input.collapsed,
      badge: null,
    };
  }
  return {
    rendered: true,
    expanded: true,
    badge: input.hidden ? 'hidden' : input.zen ? 'zen' : input.collapsed ? 'collapsed' : null,
  };
}
