import { describe, expect, test } from 'bun:test';
import { measureStylingRatchet } from '../../scripts/measure-styling-ratchet';

describe('styling ratchet', () => {
  test('tokenised forms are free', () => {
    const counts = measureStylingRatchet([
      'className="text-xs font-medium tracking-wide leading-ui p-2 gap-1 size-4"',
      'className="text-[var(--text-sm)] size-(--icon-size) p-[var(--shell-spacing)]"',
      'font-size: var(--text-sm); font-weight: var(--font-weight-medium);',
    ]);
    for (const value of Object.values(counts)) {
      // distinctSizeClassValues / distinctSpacingScaleValues count the
      // steps in use (size-4, p-2/gap-1), everything else stays 0.
      expect(value).toBeLessThanOrEqual(2);
    }
    expect(counts.textArbitraryPx).toBe(0);
    expect(counts.spacingArbitraryLiteral).toBe(0);
    expect(counts.cssFontSizeLiteral).toBe(0);
  });

  test('hardcoded literals are counted', () => {
    const counts = measureStylingRatchet([
      'className="text-[11px] leading-relaxed tracking-[0.2em] p-[3px] size-[13px] w-[220px]"',
      '<Icon size={14} strokeWidth={1.75} />',
      'font-size: 0.75rem; font-weight: 600; line-height: 1.4;',
      'style={{ fontSize: 13 }}',
    ]);
    expect(counts.textArbitraryPx).toBe(1);
    expect(counts.leadingNonToken).toBe(1);
    expect(counts.trackingArbitrary).toBe(1);
    expect(counts.spacingArbitraryLiteral).toBe(1);
    expect(counts.iconSizeClassArbitraryPx).toBe(1);
    expect(counts.arbitraryPxOther).toBe(1);
    expect(counts.iconSizePropNumeric).toBe(1);
    expect(counts.iconStrokeWidthNumeric).toBe(1);
    expect(counts.cssFontSizeLiteral).toBe(1);
    expect(counts.cssFontWeightLiteral).toBe(1);
    expect(counts.cssLineHeightLiteral).toBe(1);
    expect(counts.inlineFontSizeNumeric).toBe(1);
  });

  test('token definitions are not consumption', () => {
    // --sidebar-font-size: 12px defines a token; only a bare
    // font-size: declaration consumes a hardcoded value.
    const counts = measureStylingRatchet([
      '--sidebar-font-size: 12px; --x-font-weight: 500; --y-line-height: 1.4;',
    ]);
    expect(counts.cssFontSizeLiteral).toBe(0);
    expect(counts.cssFontWeightLiteral).toBe(0);
    expect(counts.cssLineHeightLiteral).toBe(0);
  });

  test('distinct metrics count steps, not occurrences', () => {
    const counts = measureStylingRatchet([
      'className="text-[11px] text-[11px] size-3.5 size-3.5 p-1 gap-2"',
      '<Icon size={14} /><Icon size={14} /><Icon size={15} />',
    ]);
    expect(counts.textArbitraryPx).toBe(2);
    expect(counts.distinctTextArbitraryPx).toBe(1);
    expect(counts.distinctIconSizePropValues).toBe(2);
    expect(counts.distinctSizeClassValues).toBe(1);
    expect(counts.distinctSpacingScaleValues).toBe(2);
  });

  test('comment lines are exempt', () => {
    const counts = measureStylingRatchet([
      '// never write text-[11px] or size={14}',
      ' * p-[3px] in a doc comment',
    ]);
    expect(counts.textArbitraryPx).toBe(0);
    expect(counts.iconSizePropNumeric).toBe(0);
    expect(counts.spacingArbitraryLiteral).toBe(0);
  });
});
