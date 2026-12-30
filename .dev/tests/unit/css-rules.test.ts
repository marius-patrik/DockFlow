import { describe, expect, test } from 'bun:test';
import { parseCss } from '../../scripts/css-rules';

describe('parseCss (PLAN 34 stylesheet contract access)', () => {
  const sheet = parseCss(`
    /* a comment with a fake rule: .ghost { color: red; } */
    @import "./base.css";
    :root { --gap: 4px; --shadow: 0 1px 2px rgb(0 0 0 / 0.2); }
    [data-slot=card], .card:hover { border-radius: var(--radius); padding: calc(var(--gap) * 2); }
    @media (pointer: coarse) {
      :root { --gap: 8px; }
      .card { padding: 12px; }
    }
    @keyframes pulse { from { opacity: 0; } to { opacity: 1; } }
  `);

  test('imports and selectors are exact sets', () => {
    expect(sheet.imports).toEqual(['./base.css']);
    expect([...sheet.selectors].sort()).toEqual([
      '.card',
      '.card:hover',
      ':root',
      '[data-slot="card"]',
      'from',
      'to',
    ]);
    expect([...sheet.contexts].sort()).toEqual(['@keyframes pulse', '@media (pointer: coarse)']);
  });

  test('declarations resolve per selector, last rule wins', () => {
    expect(sheet.declaration('[data-slot="card"]', 'border-radius')).toBe('var(--radius)');
    expect(sheet.declaration('.card', 'padding')).toBe('12px');
    expect(sheet.declaration('.missing', 'padding')).toBeUndefined();
    expect(sheet.declarationWhere('data-slot', 'padding')).toBe('calc(var(--gap) * 2)');
    expect(sheet.hasSelector('.card:hover')).toBe(true);
    expect(sheet.hasSelector('.ghost')).toBe(false);
  });

  test('custom properties keep every value in sheet order', () => {
    expect(sheet.customProperties.get('--gap')).toBe('8px');
    expect(sheet.customPropertyValues('--gap')).toEqual(['4px', '8px']);
    expect(sheet.customProperties.get('--shadow')).toBe('0 1px 2px rgb(0 0 0 / 0.2)');
    expect(sheet.values('opacity')).toEqual(['0', '1']);
  });

  test('at-rule context rides on nested rules', () => {
    const coarse = sheet.rules.filter((rule) => rule.context.includes('@media (pointer: coarse)'));
    expect(coarse.map((rule) => rule.selector)).toEqual([':root', '.card']);
  });
});
