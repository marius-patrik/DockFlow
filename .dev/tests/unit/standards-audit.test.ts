import { describe, expect, test } from 'bun:test';
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseCss } from '../../scripts/css-rules';

/**
 * Structural standards: no page titles in app surfaces, and legacy icon
 * classes bucket into the three shared icon-size tokens. Theme values are
 * user/design choices (adjustable settings/theme vars), judged on the
 * diff — never pinned here.
 */
const root = path.resolve(import.meta.dir, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

describe('standards audit', () => {
  test('no page titles (h1) in app surfaces', () => {
    const offenders: string[] = [];
    const files = globSync('packages/client/src/{components,panels}/**/*.tsx', { cwd: root });
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      if (file.includes('components/hairline/') || file.includes('components/react-bits/')) {
        continue;
      }
      if (/<h1[\s>]/.test(read(file))) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });

  test('legacy icon classes all bucket into the three tokens', () => {
    const css = parseCss(read('packages/client/src/index.css'));
    const bucket = css.rules.find(
      (rule) =>
        rule.selector.includes('[class*="size-"]') &&
        !rule.selector.includes(':not([class*="size-"])'),
    );
    expect(bucket?.declarations.width).toBe('var(--icon-size-lg)');
  });
});
