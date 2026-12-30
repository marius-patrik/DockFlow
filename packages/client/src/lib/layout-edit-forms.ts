import type { ShellElementStyle } from '@/lib/shell-layout';

/** Sentinel selection id for the Dockview tab bar (not a shell instance). */
export const TAB_BAR_SELECTION_ID = '__tab-bar__';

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

export interface EditModeRegionState {
  rendered: boolean;
  expanded: boolean;
  /** Why the region would normally be absent, shown as a badge. */
  badge: 'hidden' | 'collapsed' | 'zen' | null;
}
export { resolveEditModeRegion } from './resolve-edit-mode-region';
