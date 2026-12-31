import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { Button, buttonVariants } from '../../../packages/client/src/components/ui/button';

/**
 * One button system (PLAN row 2): every variant, size and shape of
 * the canonical Button — including link/row/plain and
 * icon-xs/icon-lg/none, which the previous gate never exercised —
 * shares the one radius token and focus/disabled behaviour, and each
 * variant/size actually changes the rendered classes (a dead variant
 * that renders identically to another is a defect, not a system).
 */
const VARIANTS = [
  'default',
  'outline',
  'secondary',
  'ghost',
  'destructive',
  'link',
  'row',
  'plain',
] as const;
const SIZES = [
  'default',
  'xs',
  'sm',
  'lg',
  'xl',
  'icon',
  'icon-xs',
  'icon-sm',
  'icon-lg',
  'none',
] as const;

describe('canonical button system', () => {
  test('every variant and size shares the button radius token', () => {
    for (const variant of VARIANTS) {
      for (const size of SIZES) {
        expect(buttonVariants({ variant, size })).toContain('rounded-(--button-radius)');
      }
    }
  });

  test('every variant renders distinct classes and every size renders distinct classes', () => {
    const variantClasses = VARIANTS.map((variant) => buttonVariants({ variant }));
    expect(new Set(variantClasses).size).toBe(VARIANTS.length);
    const sizeClasses = SIZES.map((size) => buttonVariants({ size }));
    expect(new Set(sizeClasses).size).toBe(SIZES.length);
  });

  test('pill is the only sanctioned alternate shape', () => {
    expect(buttonVariants({ shape: 'pill' })).toContain('rounded-full');
    expect(buttonVariants({ shape: 'default' })).toContain('rounded-(--button-radius)');
    // Through the component, cn merge makes pill win over the token.
    const html = renderToString(createElement(Button, { shape: 'pill' }, 'Go'));
    expect(html).toContain('rounded-full');
    expect(html).toContain('data-shape="pill"');
  });

  test('rendered button stamps variant/size and carries focus/disabled behaviour', () => {
    for (const variant of VARIANTS) {
      const html = renderToString(
        createElement(Button, { variant, size: 'icon-sm', disabled: true }, 'Go'),
      );
      expect(html).toContain(`data-variant="${variant}"`);
      expect(html).toContain('data-size="icon-sm"');
      // Ring width token is shared; destructive recolours the ring.
      expect(html).toContain('focus-visible:ring-(length:--ring-width)');
      expect(html).toContain('disabled:opacity-50');
    }
  });

  test('outline and secondary share border and hover language', () => {
    expect(buttonVariants({ variant: 'outline' })).toContain('border-border');
    expect(buttonVariants({ variant: 'secondary' })).toContain('border-border');
    expect(buttonVariants({ variant: 'ghost' })).toContain('hover:bg-secondary');
  });
});
