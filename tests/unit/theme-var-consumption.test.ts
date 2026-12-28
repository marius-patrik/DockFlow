import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { measureThemeDrift } from '../../scripts/theme-drift';

const read = (file: string) => readFileSync(path.join(import.meta.dir, '../..', file), 'utf8');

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

  test('previously dead vars are wired at their surfaces', () => {
    expect(read('src/components/AuthControls/part-01.tsx')).toContain('w-(--account-menu-width)');
    expect(read('src/components/SetupChecklist.tsx')).toContain('var(--setup-checklist-gap)');
    expect(read('src/index.css')).toContain(
      'padding-inline: var(--window-control-cluster-padding-inline)',
    );
    expect(read('src/lib/build-monaco-widget-colors.ts')).toContain(
      "'diffEditorGutter.insertedLineBackground': diffGutterInsert",
    );
  });
});
