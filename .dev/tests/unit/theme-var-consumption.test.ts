import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { measureThemeDrift } from '../../scripts/theme-drift';
import { tsStructure } from '../../scripts/ts-structure';

const structure = (file: string) =>
  tsStructure(readFileSync(path.join(import.meta.dir, '../../..', file), 'utf8'));

describe('theme var consumption (P0 #26)', () => {
  test('no registered var is unconsumed outside the reasoned allowlist', () => {
    const unconsumed = measureThemeDrift().filter((entry) =>
      entry.startsWith('unconsumed-registered-var'),
    );
    expect(unconsumed).toEqual([]);
  }, 60_000);

  test('registry defaults and CSS defaults agree (theme-drift zero)', () => {
    expect(measureThemeDrift()).toEqual([]);
  }, 60_000);

  test('previously dead vars are wired at their surfaces', () => {
    expect(
      structure('packages/client/src/components/AuthControls/account-menu.tsx').stringLiterals,
    ).toContain('w-(--account-menu-width)');
    expect(
      structure('packages/client/src/components/setup-checklist.tsx').stringLiterals,
    ).toContain('var(--setup-checklist-gap)');
    const monaco = structure('plugins/code/functions/build-monaco-widget-colors.ts');
    expect(monaco.stringLiterals).toContain('diffEditorGutter.insertedLineBackground');
    expect(monaco.identifiers).toContain('diffGutterInsert');
  });
});
