import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const source = readFileSync(
  path.join(import.meta.dir, '../../../packages/client/src/components/SearchView.tsx'),
  'utf8',
);

describe('SearchView accessible names (P0 #42)', () => {
  test('glyph toggles carry their tooltip as accessible name', () => {
    expect(source).toContain('aria-pressed={active}');
    expect(source).toContain('aria-label={title}');
  });

  test('every placeholder input also has an aria-label', () => {
    const placeholders = source.match(/placeholder=/g) ?? [];
    const labels = source.match(/aria-label=/g) ?? [];
    // 4 inputs + the shared Toggle definition.
    expect(placeholders.length).toBe(4);
    expect(labels.length).toBeGreaterThanOrEqual(placeholders.length + 1);
  });

  test('disclosure toggles expose expanded state, summary is a live region', () => {
    expect(source).toContain('aria-expanded={showReplace}');
    expect(source).toContain('aria-expanded={showFilters}');
    expect(source).toContain('aria-live="polite"');
  });
});
