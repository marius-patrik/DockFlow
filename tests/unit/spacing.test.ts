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
const css = readFileSync(path.join(import.meta.dir, '../../src/index.css'), 'utf8');

function tokenValue(name: string): string {
  const match = css.match(new RegExp(`^\\s*${name}:\\s*([^;]+);`, 'm'));
  if (!match) throw new Error(`token ${name} not defined in index.css`);
  return match[1].trim();
}

describe('shell spacing tokens', () => {
  test('main gap is snapped to even px', () => {
    expect(tokenValue('--main-gap')).toBe(
      'round(calc(var(--main-inset) * var(--touch-spacing-multiplier)), 2px)',
    );
  });

  test('shell spacing derives from the main gap (single source, 4px floor)', () => {
    // Floor keeps chrome usable under flush profiles (--main-inset: 0).
    expect(tokenValue('--shell-spacing')).toBe('max(var(--main-gap), 4px)');
  });

  test('tab spacing is the documented 1.5x multiple', () => {
    expect(tokenValue('--tab-spacing')).toBe('calc(var(--shell-spacing) * 1.5)');
  });

  test('chrome bar height is derived: element + 1x spacing (one owner per junction)', () => {
    expect(tokenValue('--chrome-bar-height')).toBe(
      'calc(var(--chrome-element-height) + var(--shell-spacing))',
    );
    expect(tokenValue('--titlebar-height-px')).toBe('var(--chrome-titlebar-height)');
    expect(tokenValue('--statusbar-height-px')).toBe('var(--chrome-statusbar-height)');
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
