import { describe, expect, test } from 'bun:test';
import { cn } from 'cn';
import { buttonVariants } from '@/components/ui/button';

// Button renders cn(buttonVariants(...)): assert the merged classes.
const rendered = (props: Parameters<typeof buttonVariants>[0]) =>
  cn(buttonVariants(props)).split(' ');

describe('canonical Button row alignment', () => {
  test('row and plain variants start-align their content', () => {
    for (const variant of ['row', 'plain'] as const) {
      const classes = rendered({ variant, size: 'none' });
      expect(classes).toContain('justify-start');
      expect(classes).toContain('text-start');
      expect(classes.filter((c) => c.startsWith('justify-'))).toEqual(['justify-start']);
    }
  });

  test('chrome variants keep centred content, className can centre a plain tile', () => {
    expect(rendered({ variant: 'default' })).toContain('justify-center');
    const centred = rendered({
      variant: 'plain',
      size: 'none',
      className: 'justify-center text-center',
    });
    expect(centred).toContain('justify-center');
    expect(centred.filter((c) => c.startsWith('justify-'))).toEqual(['justify-center']);
  });
});
