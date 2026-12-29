import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dir, '../../..');
const css = readFileSync(path.join(root, 'packages/client/src/forced-colors.css'), 'utf8');
const indexCss =
  readFileSync(path.join(root, 'packages/client/src/index.css'), 'utf8') +
  readFileSync(path.join(root, 'packages/client/src/theme-defaults.generated.css'), 'utf8');
const entry = readFileSync(path.join(root, 'packages/client/src/index.tsx'), 'utf8');

const SYSTEM =
  /^(Canvas|CanvasText|Highlight|HighlightText|ButtonFace|ButtonText|Field|GrayText|LinkText|transparent|none|0px|1|2px)$/;

describe('forced-colors completeness (UX §8)', () => {
  test('imported after index.css so mappings win', () => {
    expect(entry.indexOf("import './forced-colors.css'")).toBeGreaterThan(
      entry.indexOf("import './index.css'"),
    );
  });

  test('every mapped var exists in the theme CSS and maps to a system value', () => {
    const mappings = [...css.matchAll(/^\s+(--[a-z0-9-]+):\s*([^;]+);/gm)];
    expect(mappings.length).toBeGreaterThan(80);
    for (const [, name, value] of mappings) {
      expect(indexCss, `${name} must be a real theme var`).toContain(`${name}:`);
      expect(value!.trim(), `${name} must map to a system colour`).toMatch(SYSTEM);
    }
  });

  test('core surfaces and state cues are covered', () => {
    for (const name of [
      '--shell-background',
      '--sidebar-material-background',
      '--tab-active-background',
      '--statusbar-background',
      '--activitybar-background',
      '--muted-foreground',
      '--destructive',
      '--selection-background',
    ]) {
      expect(css).toContain(`${name}:`);
    }
    // Focus/selection/disabled survive colour forcing without colour alone.
    expect(css).toContain(':focus-visible');
    expect(css).toContain('outline: 2px solid Highlight');
    expect(css).toContain('::selection');
    expect(css).toContain('color: GrayText');
  });
});
