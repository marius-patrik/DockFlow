import { describe, expect, test } from 'bun:test';
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { iconSizeToken, iconSizeTokenClass } from '../../src/lib/icon-size-token';
import { THEME_VARIABLES } from '../../src/lib/theme-registry';

const root = path.resolve(import.meta.dir, '../..');
const TOKENS = ['--icon-size-sm', '--icon-size', '--icon-size-lg'];
const FORBIDDEN = [
  '--activitybar-icon-size',
  '--activitybar-horizontal-icon-size',
  '--search-icon-size',
  '--tabbar-control-icon-size',
  '--layout-controls-icon-size',
  '--empty-state-icon-size',
  '--account-chevron-size',
  '--breadcrumb-separator-size',
  '--icon-size-xs',
  '--icon-size-xl',
];

function sourceFiles(): string[] {
  return globSync('{src,profiles,.data/resourcepacks}/**/*.{ts,tsx,css,json,yaml}', {
    cwd: root,
  }).filter(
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
    for (const file of sourceFiles()) {
      const text = readFileSync(path.join(root, file), 'utf8');
      // Cheap guards first: most files mention no icon-size var at all.
      if (
        text.includes('icon') ||
        text.includes('chevron-size') ||
        text.includes('separator-size')
      ) {
        for (const name of FORBIDDEN) {
          if (text.includes(name)) offenders.push(`${file}: ${name}`);
        }
        for (const match of text.matchAll(/--[a-z0-9-]*icon[a-z0-9-]*size[a-z0-9-]*/g)) {
          if (!TOKENS.includes(match[0])) offenders.push(`${file}: ${match[0]}`);
        }
      }
      if (text.includes('calc(') && text.includes('--icon-size')) {
        for (const line of text.split('\n')) {
          if (!/calc\([^)]*--icon-size/.test(line)) continue;
          const derivation =
            file === 'src/index.css' &&
            /--icon-size-(?:sm|lg): calc\(var\(--icon-size\) \* (?:0\.875|1\.25)\);/.test(line);
          if (!derivation) offenders.push(`${file}: ${line.trim()}`);
        }
      }
      if (file.endsWith('.tsx') && text.includes('size={')) {
        for (const match of text.matchAll(/size=\{(\d+)\}/g)) {
          // size={1} is the diagram background dot, not an icon.
          if (!['1', '14', '16', '20'].includes(match[1])) {
            offenders.push(`${file}: size={${match[1]}}`);
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  }, 30_000);

  test('CSS buckets legacy classes into the three tokens', () => {
    const css = readFileSync(path.join(root, 'src/index.css'), 'utf8');
    expect(css).toContain('--icon-size-sm: calc(var(--icon-size) * 0.875);');
    expect(css).toContain('--icon-size-lg: calc(var(--icon-size) * 1.25);');
    expect(css).toContain('svg.lucide.size-3\\.5');
    expect(css).toContain('width: var(--icon-size-sm);');
    expect(css).toContain('svg.lucide.size-4');
    expect(css).toContain('width: var(--icon-size);');
    // Large bucket is generic (any size-* step past base, token classes
    // excluded) rather than an enumeration of every step.
    expect(css).toContain('[class*="size-"]:not([class*="size-("])');
    expect(css).toContain('width: var(--icon-size-lg);');
  });
});
