import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseCss } from '../../scripts/css-rules';

const root = path.join(import.meta.dir, '../../..');
const sheet = parseCss(
  readFileSync(path.join(root, 'packages/client/src/forced-colors.css'), 'utf8'),
);
const theme = parseCss(
  readFileSync(path.join(root, 'packages/client/src/index.css'), 'utf8') +
    readFileSync(path.join(root, 'packages/client/src/theme-defaults.generated.css'), 'utf8'),
);
const entry = readFileSync(path.join(root, 'packages/client/src/index.tsx'), 'utf8');

const SYSTEM =
  /^(Canvas|CanvasText|Highlight|HighlightText|ButtonFace|ButtonText|Field|GrayText|LinkText|transparent|none|0px|1|2px)$/;

describe('forced-colors completeness (UX §8)', () => {
  test('imported after index.css so mappings win', () => {
    // Parsed import statements in order (tsStructure imports are sorted).
    const importLines = entry
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('import '));
    expect(importLines.indexOf("import './index.css';")).toBeGreaterThanOrEqual(0);
    expect(importLines.indexOf("import './forced-colors.css';")).toBeGreaterThan(
      importLines.indexOf("import './index.css';"),
    );
  });

  test('every mapped var exists in the theme CSS and maps to a system value', () => {
    expect(sheet.contexts).toEqual(new Set(['@media (forced-colors: active)']));
    const mappings = sheet.rules.flatMap((rule) =>
      Object.entries(rule.declarations).filter(([name]) => name.startsWith('--')),
    );
    expect(mappings.length).toBe(127);
    const offenders = mappings
      .filter(([name, value]) => !theme.customProperties.has(name) || !SYSTEM.test(value))
      .map(([name, value]) => `${name}: ${value}`);
    expect(offenders).toEqual([]);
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
      expect(sheet.customProperties.has(name), name).toBe(true);
    }
    // Focus/selection/disabled survive colour forcing without colour alone.
    // !important: must beat focus-ring.css's outline:none (issue #1868).
    expect(sheet.declaration(':focus-visible', 'outline')).toBe('2px solid Highlight !important');
    expect(sheet.declaration('::selection', 'background')).toBe('Highlight');
    expect(sheet.declaration(':disabled', 'color')).toBe('GrayText');
  });
});
