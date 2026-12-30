import { describe, expect, test } from 'bun:test';
import { measureThemeDrift } from '../../scripts/theme-drift';

describe('theme var consumption (P0 #26)', () => {
  test('no registered var is unconsumed outside the reasoned allowlist', () => {
    const unconsumed = measureThemeDrift().filter((entry) =>
      entry.startsWith('unconsumed-registered-var'),
    );
    expect(unconsumed).toEqual([]);
  });

  test('registry defaults and CSS defaults agree (theme-drift zero)', () => {
    expect(measureThemeDrift()).toEqual([]);
  });
});
