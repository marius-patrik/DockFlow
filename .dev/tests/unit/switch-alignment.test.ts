import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');
const source = read('packages/client/src/components/ui/switch.tsx');
const defaults = read('packages/client/src/theme-defaults.generated.css');

function themeVarPx(name: string): number {
  const match = defaults.match(new RegExp(`${name}:\\s*([0-9.]+)(px|rem)`));
  if (!match) throw new Error(`missing ${name} in theme defaults`);
  const value = Number(match[1]);
  return match[2] === 'rem' ? value * 16 : value;
}

describe('canonical switch alignment', () => {
  test('inset and travel derive from the adjustable --switch-* variables', () => {
    expect(source).toContain(
      '[--_switch-inset:max(0px,calc((var(--_switch-height)-var(--_switch-thumb))/2))]',
    );
    expect(source).toContain(
      'data-checked:translate-x-[max(0px,calc(var(--_switch-width)-var(--_switch-thumb)-2*var(--_switch-inset)))]',
    );
    expect(source).toContain(
      'rtl:data-checked:-translate-x-[max(0px,calc(var(--_switch-width)-var(--_switch-thumb)-2*var(--_switch-inset)))]',
    );
    expect(source).toContain('[margin-inline-start:max(0px,calc(var(--_switch-inset)-1px))]');
    // sm scales every geometry variable, so the derivation is shared.
    expect(source).toContain('data-[size=sm]:[--_switch-width:calc(var(--switch-width)*0.75)]');
    expect(source).toContain('data-[size=sm]:[--_switch-height:calc(var(--switch-height)*0.75)]');
    expect(source).toContain(
      'data-[size=sm]:[--_switch-thumb:calc(var(--switch-thumb-size)*0.75)]',
    );
  });

  test('default geometry is concentric: equal gap on all sides, both states', () => {
    const width = themeVarPx('--switch-width');
    const height = themeVarPx('--switch-height');
    const thumb = themeVarPx('--switch-thumb-size');
    const inset = Math.max(0, (height - thumb) / 2);
    const travel = Math.max(0, width - thumb - 2 * inset);
    // Unchecked: thumb starts at inset (1px border + inset-1px margin).
    expect(1 + Math.max(0, inset - 1)).toBeCloseTo(inset);
    // Checked: right gap equals the unchecked/vertical inset.
    expect(width - (inset + travel) - thumb).toBeCloseTo(inset);
    expect(inset).toBeGreaterThan(0);
  });
});
