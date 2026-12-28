export type OptionFieldKind = 'toggle' | 'select' | 'number' | 'text' | 'colour';

export interface ToolOptionField {
  key: string;
  label: string;
  kind: OptionFieldKind;
  default: boolean | number | string;
  /** select choices */
  options?: string[] | undefined;
  min?: number | undefined;
  max?: number | undefined;
  step?: number | undefined;
  unit?: string | undefined;
}

export interface ToolOptionsDef {
  tool: string;
  group: string;
  fields: ToolOptionField[];
  /** honest status note for tools whose workspace lives elsewhere */
  status?: string;
}

export const t = (key: string, label: string, def = false): ToolOptionField => ({
  key,
  label,
  kind: 'toggle',
  default: def,
});
export const sel = (
  key: string,
  label: string,
  options: string[],
  def?: string,
): ToolOptionField => ({
  key,
  label,
  kind: 'select',
  options,
  default: def ?? options[0] ?? '',
});
export const num = (
  key: string,
  label: string,
  def: number,
  min: number,
  max: number,
  unit?: string,
  step = 1,
): ToolOptionField => ({ key, label, kind: 'number', default: def, min, max, step, unit });
export const txt = (key: string, label: string, def = ''): ToolOptionField => ({
  key,
  label,
  kind: 'text',
  default: def,
});
export const col = (key: string, label: string, def: string): ToolOptionField => ({
  key,
  label,
  kind: 'colour',
  default: def,
});

export const SELECTION_OPS = ['new', 'add', 'subtract', 'intersect'];
export const selectionFields = (extra: ToolOptionField[] = []): ToolOptionField[] => [
  sel('operation', 'Selection operation', SELECTION_OPS),
  num('feather', 'Feather', 0, 0, 1000, 'px'),
  t('antiAlias', 'Anti-alias', true),
  ...extra,
];
export const brushFields = (extra: ToolOptionField[] = []): ToolOptionField[] => [
  txt('preset', 'Brush preset', 'Soft Round'),
  num('size', 'Size', 30, 1, 5000, 'px'),
  num('hardness', 'Hardness', 0, 0, 100, '%'),
  num('opacity', 'Opacity', 100, 0, 100, '%'),
  num('flow', 'Flow', 100, 0, 100, '%'),
  num('smoothing', 'Smoothing', 10, 0, 100, '%'),
  num('angle', 'Angle', 0, -180, 180, '°'),
  sel('symmetry', 'Symmetry', ['none', 'vertical', 'horizontal', 'both', 'diagonal']),
  t('pressureSize', 'Pressure controls size'),
  t('pressureOpacity', 'Pressure controls opacity'),
  ...extra,
];
export const sampleFields = (): ToolOptionField[] => [
  sel(
    'sampleSize',
    'Sample size',
    ['point', '3x3', '5x5', '11x11', '31x31', '51x51', '101x101'],
    '3x3',
  ),
  sel('sample', 'Sample', ['current-layer', 'current-and-below', 'all-layers'], 'all-layers'),
];
