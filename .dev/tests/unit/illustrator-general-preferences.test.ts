import { describe, expect, test } from 'bun:test';
import { defaultVectorPreferences } from '@dockflow/plugin-vector/functions/illustrator/default-vector-preferences';
import { resolveVectorCornerRadius } from '../../../plugins/vector/functions/illustrator/resolve-vector-corner-radius';
import { resolveVectorToolTip } from '../../../plugins/vector/functions/illustrator/resolve-vector-tool-tip';

const prefs = (general: Partial<ReturnType<typeof defaultVectorPreferences>['general']>) => {
  const base = defaultVectorPreferences();
  return { ...base, general: { ...base.general, ...general } };
};

describe('vector General preferences wiring (§23)', () => {
  test('tool tips off suppresses the tooltip', () => {
    expect(resolveVectorToolTip(prefs({ toolTips: false }), 'Pen', 'P')).toBeUndefined();
    expect(
      resolveVectorToolTip(prefs({ toolTips: false, richToolTips: true }), 'Fill'),
    ).toBeUndefined();
  });

  test('rich tool tips append the shortcut/detail, plain show label only', () => {
    expect(resolveVectorToolTip(prefs({}), 'Pen', 'P')).toBe('Pen (P)');
    expect(resolveVectorToolTip(prefs({ richToolTips: false }), 'Pen', 'P')).toBe('Pen');
    expect(resolveVectorToolTip(prefs({}), 'Fill')).toBe('Fill');
  });

  test('corner radius resolves the preference clamped to 0–200', () => {
    expect(resolveVectorCornerRadius(prefs({}))).toBe(9);
    expect(resolveVectorCornerRadius(prefs({ cornerRadius: 24 }))).toBe(24);
    expect(resolveVectorCornerRadius(prefs({ cornerRadius: 0 }))).toBe(0);
    expect(resolveVectorCornerRadius(prefs({ cornerRadius: 999 }))).toBe(200);
    expect(resolveVectorCornerRadius(prefs({ cornerRadius: -5 }))).toBe(0);
    expect(resolveVectorCornerRadius(prefs({ cornerRadius: Number.NaN }))).toBe(9);
  });
});
