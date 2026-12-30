import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { tsStructure } from '../../scripts/ts-structure';

const view = tsStructure(
  readFileSync(
    path.join(import.meta.dir, '../../../packages/client/src/components/SearchView.tsx'),
    'utf8',
  ),
);
const usagesWith = (prop: string) => view.jsxUsages.filter((usage) => usage.includes(prop));

describe('SearchView accessible names (P0 #42)', () => {
  test('glyph toggles carry their tooltip as accessible name', () => {
    expect(usagesWith('aria-pressed={active}')).toHaveLength(1);
    expect(usagesWith('aria-label={title}')).toHaveLength(1);
  });

  test('every placeholder input also has an aria-label', () => {
    const placeholders = usagesWith('placeholder=');
    const labels = usagesWith('aria-label=');
    // 4 inputs + the shared Toggle definition.
    expect(placeholders).toHaveLength(4);
    expect(labels.length).toBeGreaterThanOrEqual(placeholders.length + 1);
  });

  test('disclosure toggles expose expanded state, summary is a live region', () => {
    expect(usagesWith('aria-expanded={showReplace}')).toHaveLength(1);
    expect(usagesWith('aria-expanded={showFilters}')).toHaveLength(1);
    expect(usagesWith('aria-live="polite"')).toHaveLength(1);
  });
});
