import { describe, expect, test } from 'bun:test';
import { buttonVariants } from '../../../packages/client/src/components/ui/button';

describe('canonical button system', () => {
  test('every variant and size shares the button radius token', () => {
    for (const variant of ['default', 'outline', 'secondary', 'ghost', 'destructive'] as const) {
      for (const size of ['xs', 'sm', 'default', 'lg', 'xl', 'icon', 'icon-sm'] as const) {
        expect(buttonVariants({ variant, size })).toContain('rounded-(--button-radius)');
      }
    }
  });
  test('pill is the only sanctioned alternate shape', () => {
    expect(buttonVariants({ shape: 'pill' })).toContain('rounded-full');
  });
  test('outline and secondary share border and hover language', () => {
    expect(buttonVariants({ variant: 'outline' })).toContain('border-border');
    expect(buttonVariants({ variant: 'secondary' })).toContain('border-border');
    expect(buttonVariants({ variant: 'ghost' })).toContain('hover:bg-secondary');
  });
});
