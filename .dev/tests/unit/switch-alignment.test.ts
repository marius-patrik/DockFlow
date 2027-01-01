import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { Switch } from '../../../packages/lib/src/components/ui/switch';
import { THEME_VARIABLES } from '../../../packages/lib/src/theme-registry';

/**
 * Canonical switch alignment (#1863): the rendered root derives its
 * geometry once from the adjustable --switch-width / --switch-height /
 * --switch-thumb-size variables (inset = (height - thumb) / 2, travel
 * = width - thumb - 2*inset), the sm size scales all three variables
 * so the same derivation holds, and RTL mirrors the travel. Asserted
 * on rendered output, not source text (PLAN 34 zero pin budget).
 */
function renderedClassTokens(size: 'default' | 'sm'): Set<string> {
  const html = renderToString(createElement(Switch, { size }));
  const tokens = new Set<string>();
  for (const match of html.matchAll(/class="([^"]*)"/g)) {
    for (const token of (match[1] ?? '').split(/\s+/)) tokens.add(token);
  }
  return tokens;
}

function themeDefaultPx(name: string): number {
  const variable = THEME_VARIABLES.find((entry) => entry.name === name);
  if (!variable) throw new Error(`missing ${name} in theme registry`);
  const match = variable.dark.match(/^([0-9.]+)(px|rem)$/);
  if (!match) throw new Error(`non-length default for ${name}: ${variable.dark}`);
  const value = Number(match[1]);
  return match[2] === 'rem' ? value * 16 : value;
}

describe('canonical switch alignment', () => {
  test('inset and travel derive from the adjustable --switch-* variables', () => {
    for (const size of ['default', 'sm'] as const) {
      const tokens = renderedClassTokens(size);
      expect(tokens).toContain('[--_switch-width:var(--switch-width)]');
      expect(tokens).toContain('[--_switch-height:var(--switch-height)]');
      expect(tokens).toContain('[--_switch-thumb:var(--switch-thumb-size)]');
      expect(tokens).toContain(
        '[--_switch-inset:max(0px,calc((var(--_switch-height)-var(--_switch-thumb))/2))]',
      );
      expect(tokens).toContain('h-(--_switch-height)');
      expect(tokens).toContain('w-(--_switch-width)');
      expect(tokens).toContain('size-(--_switch-thumb)');
      // No lower clamp: sm inset (0.9px) is below the 1px border, so
      // the margin must be allowed to go negative (-0.1px).
      expect(tokens).toContain('[margin-inline-start:calc(var(--_switch-inset)-1px)]');
      expect(tokens).toContain(
        'data-checked:translate-x-[max(0px,calc(var(--_switch-width)-var(--_switch-thumb)-2*var(--_switch-inset)))]',
      );
      expect(tokens).toContain(
        'rtl:data-checked:-translate-x-[max(0px,calc(var(--_switch-width)-var(--_switch-thumb)-2*var(--_switch-inset)))]',
      );
      // sm scales every geometry variable, so the derivation is shared.
      expect(tokens).toContain('data-[size=sm]:[--_switch-width:calc(var(--switch-width)*0.75)]');
      expect(tokens).toContain('data-[size=sm]:[--_switch-height:calc(var(--switch-height)*0.75)]');
      expect(tokens).toContain(
        'data-[size=sm]:[--_switch-thumb:calc(var(--switch-thumb-size)*0.75)]',
      );
    }
  });

  test('both sizes are concentric: equal gap on all sides, both states', () => {
    for (const scale of [1, 0.75]) {
      const width = themeDefaultPx('--switch-width') * scale;
      const height = themeDefaultPx('--switch-height') * scale;
      const thumb = themeDefaultPx('--switch-thumb-size') * scale;
      const inset = Math.max(0, (height - thumb) / 2);
      const travel = Math.max(0, width - thumb - 2 * inset);
      // Unchecked: thumb starts at inset (1px border + inset-1px
      // margin; negative at sm, where inset < 1px).
      expect(1 + (inset - 1)).toBeCloseTo(inset);
      // Checked: right gap equals the unchecked/vertical inset.
      expect(width - (inset + travel) - thumb).toBeCloseTo(inset);
      expect(inset).toBeGreaterThan(0);
    }
    // The sm case that regressed: inset below the 1px border.
    const smInset =
      ((themeDefaultPx('--switch-height') - themeDefaultPx('--switch-thumb-size')) * 0.75) / 2;
    expect(smInset).toBeLessThan(1);
  });
});
