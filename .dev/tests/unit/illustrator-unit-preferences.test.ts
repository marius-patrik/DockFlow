import { describe, expect, test } from 'bun:test';
import { defaultVectorPreferences } from '@dockflow/plugin-vector/functions/illustrator/default-vector-preferences';
import {
  formatVectorMeasurement,
  vectorRulerUnit,
} from '../../../plugins/vector/functions/illustrator/format-vector-measurement';
import type { VectorPreferences } from '../../../plugins/vector/functions/illustrator/workspace';

function prefs(patch: Partial<VectorPreferences['units']>): VectorPreferences {
  const base = defaultVectorPreferences();
  return { ...base, units: { ...base.units, ...patch } };
}

describe('vector Units preferences (§23)', () => {
  test('stock preferences render points for every kind', () => {
    const stock = defaultVectorPreferences();
    expect(formatVectorMeasurement(stock, 72)).toBe('72 pt');
    expect(formatVectorMeasurement(stock, 2, 'stroke')).toBe('2 pt');
    expect(formatVectorMeasurement(stock, 12, 'type')).toBe('12 pt');
    expect(formatVectorMeasurement(stock, 12.34)).toBe('12.3 pt');
  });

  test('each kind follows its own unit preference', () => {
    const custom = prefs({ general: 'mm', stroke: 'px', type: 'px', eastAsian: 'q' });
    expect(formatVectorMeasurement(custom, 72)).toBe('25.4 mm');
    expect(formatVectorMeasurement(custom, 72, 'stroke')).toBe('96 px');
    expect(formatVectorMeasurement(custom, 12, 'type')).toBe('16 px');
    // 1 Q = 0.25 mm; 12 pt = 4.233 mm ≈ 16.9 Q.
    expect(formatVectorMeasurement(custom, 12, 'eastAsian')).toBe('16.9 q');
    expect(formatVectorMeasurement(prefs({ general: 'in' }), 36)).toBe('0.5 in');
    expect(formatVectorMeasurement(prefs({ general: 'cm' }), 72)).toBe('2.54 cm');
  });

  test('negative and non-finite values stay honest', () => {
    expect(formatVectorMeasurement(prefs({ general: 'mm' }), -72)).toBe('-25.4 mm');
    expect(formatVectorMeasurement(defaultVectorPreferences(), Number.NaN)).toBe('—');
    expect(formatVectorMeasurement(defaultVectorPreferences(), Number.POSITIVE_INFINITY)).toBe('—');
  });

  test('general unit preference drives rulers, stock keeps document unit', () => {
    expect(vectorRulerUnit(defaultVectorPreferences(), 'mm')).toBe('mm');
    expect(vectorRulerUnit(prefs({ general: 'cm' }), 'mm')).toBe('cm');
    expect(vectorRulerUnit(prefs({ general: 'px' }), 'pt')).toBe('px');
    const bogus = prefs({ general: 'bogus' as VectorPreferences['units']['general'] });
    expect(vectorRulerUnit(bogus, 'in')).toBe('in');
  });
});
