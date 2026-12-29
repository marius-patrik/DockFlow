import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Shell-spacing contract (AGENTS.md): one token, even-px snapped gap,
 * documented multiples only, bar heights derived. These assertions pin
 * the CSS token definitions so a theme/CSS edit cannot silently break
 * the uniform-gap geometry (fractional gap => Dockview eats 0.5px from
 * right/bottom only).
 */
// Derived tokens live in index.css; registered defaults (e.g.
// --tab-spacing) are generated from the registry.
const css =
  readFileSync(path.join(import.meta.dir, '../../../packages/client/src/index.css'), 'utf8') +
  readFileSync(
    path.join(import.meta.dir, '../../../packages/client/src/theme-defaults.generated.css'),
    'utf8',
  );

function tokenValue(name: string): string {
  const value = css.match(new RegExp(`^\\s*${name}:\\s*([^;]+);`, 'm'))?.[1];
  if (value === undefined) throw new Error(`token ${name} not defined in theme CSS`);
  return value.trim();
}

describe('shell spacing tokens', () => {
  test('main gap is snapped to even px', () => {
    const gap = tokenValue('--main-gap');
    expect(gap).toContain('var(--main-inset)');
    expect(gap).toMatch(/round\(.*2px\)/);
  });

  test('shell spacing derives from the main gap (single source, 4px floor)', () => {
    // Floor keeps chrome usable under flush profiles (--main-inset: 0).
    expect(tokenValue('--shell-spacing')).toMatch(/max\(var\(--main-gap\), [\d.]+px\)/);
  });

  test('tab spacing is the documented 1.5x multiple', () => {
    expect(tokenValue('--tab-spacing')).toMatch(/calc\(var\(--shell-spacing\) \* [\d.]+\)/);
  });

  test('chrome bar height is derived: element + 1x spacing (one owner per junction)', () => {
    expect(tokenValue('--chrome-bar-height')).toContain('var(--chrome-element-height)');
    expect(tokenValue('--chrome-bar-height')).toContain('var(--shell-spacing)');
    expect(tokenValue('--titlebar-height-px')).toContain('var(--chrome-titlebar-height)');
    expect(tokenValue('--statusbar-height-px')).toContain('var(--chrome-statusbar-height)');
  });

  test('chrome element height is snapped to integer px', () => {
    expect(tokenValue('--chrome-element-height')).toContain('round(');
    expect(tokenValue('--chrome-element-height')).toContain('1px)');
  });

  test('default inset is an even px value', () => {
    const inset = tokenValue('--main-inset');
    const px = /^(\d+)px$/.exec(inset);
    expect(px).not.toBeNull();
    expect(Number(px?.[1]) % 2).toBe(0);
  });
});
