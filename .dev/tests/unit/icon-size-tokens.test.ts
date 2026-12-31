import { describe, expect, test } from 'bun:test';
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { iconSizeToken } from '../../../packages/client/src/lib/icon-size-token';
import { iconSizeTokenClass } from '../../../packages/client/src/lib/icon-size-token-class';
import { THEME_VARIABLES } from '../../../packages/client/src/lib/theme-registry';
import { parseCss } from '../../scripts/css-rules';

const root = path.resolve(import.meta.dir, '../../..');
const TOKENS = ['--icon-size-sm', '--icon-size', '--icon-size-lg'];

function sourceFiles(): string[] {
  return globSync(
    '{packages/client/src,packages/lib/src,plugins,apps,.data/resourcepacks}/**/*.{ts,tsx,css,json,yaml}',
    {
      cwd: root,
    },
  ).filter(
    (file) => !file.includes('components/hairline/') && !file.includes('components/react-bits/'),
  );
}

describe('icon size tokens', () => {
  test('numeric sizes bucket into small, base and large', () => {
    expect(iconSizeToken(undefined)).toBe('base');
    expect(iconSizeToken(12)).toBe('sm');
    expect(iconSizeToken(14)).toBe('sm');
    expect(iconSizeToken(15)).toBe('base');
    expect(iconSizeToken(16)).toBe('base');
    expect(iconSizeToken(17)).toBe('base');
    expect(iconSizeToken(18)).toBe('lg');
    expect(iconSizeToken(40)).toBe('lg');
    expect(iconSizeTokenClass(14)).toBe('size-3.5');
    expect(iconSizeTokenClass(16)).toBe('size-4');
    expect(iconSizeTokenClass(20)).toBe('size-5');
  });

  test('registry exposes exactly three adjustable icon-size tokens', () => {
    const names = THEME_VARIABLES.map((variable) => variable.name).filter((name) =>
      /icon.*size|size.*icon/.test(name),
    );
    expect(names.sort()).toEqual([...TOKENS].sort());
  });

  test('no surface-specific variable, scaled token or non-canonical literal returns', () => {
    const offenders: string[] = [];
    const files = sourceFiles();
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const text = readFileSync(path.join(root, file), 'utf8');
      // Cheap guards first: most files mention no icon-size var at all.
      if (
        text.includes('icon') ||
        text.includes('chevron-size') ||
        text.includes('separator-size')
      ) {
        for (const match of text.matchAll(/--[a-z0-9-]*icon[a-z0-9-]*size[a-z0-9-]*/g)) {
          if (!TOKENS.includes(match[0])) offenders.push(`${file}: ${match[0]}`);
        }
      }
      if (text.includes('calc(') && text.includes('--icon-size')) {
        for (const line of text.split('\n')) {
          if (!/calc\([^)]*--icon-size/.test(line)) continue;
          const derivation =
            ((file === 'packages/client/src/index.css' ||
              file === 'packages/client/src/theme-defaults.generated.css') &&
              /--icon-size-(?:sm|lg): calc\(var\(--icon-size\) \* [\d.]+\)/.test(line)) ||
            // Registry defaults carry the same canonical derivation, so
            // the editor shows sm/lg deriving from the base token.
            ((file.startsWith('packages/lib/src/theme-registry') ||
              file.startsWith('packages/client/src/lib/theme-registry')) &&
              /^\s*'calc\(var\(--icon-size\) \* [\d.]+\)',?$/.test(line));
          if (!derivation) offenders.push(`${file}: ${line.trim()}`);
        }
      }
      if (file.endsWith('.tsx') && text.includes('size=')) {
        // Both literal forms: size={14} and size="14".
        for (const match of text.matchAll(/size=(?:\{(\d+)\}|"(\d+)")/g)) {
          const value = match[1] ?? match[2] ?? '';
          // size={1} is the diagram background dot, not an icon.
          if (!['1', '14', '16', '20'].includes(value)) {
            offenders.push(`${file}: size=${value}`);
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  }, 30_000);

  test('CSS buckets legacy classes into the three tokens', () => {
    const css = parseCss(
      readFileSync(path.join(root, 'packages/client/src/index.css'), 'utf8') +
        readFileSync(path.join(root, 'packages/client/src/theme-defaults.generated.css'), 'utf8'),
    );
    const factor = (name: string) =>
      Number(css.customPropertyValues(name)[0]?.match(/\* ([\d.]+)\)/)?.[1]);
    expect(factor('--icon-size-sm')).toBeLessThan(1);
    expect(factor('--icon-size-lg')).toBeGreaterThan(1);
    for (const token of TOKENS) {
      expect(css.values('width')).toContain(`var(${token})`);
    }
  });
});
