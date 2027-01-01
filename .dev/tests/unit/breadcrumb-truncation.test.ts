import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { tsStructure } from '../../scripts/ts-structure';

/**
 * #1826: the search/files breadcrumb in the top bar collided and its
 * text painted over neighbours at constrained titlebar widths. Root
 * causes, measured headlessly: crumb text sat directly in the
 * inline-flex button (anonymous flex item, clips with no ellipsis),
 * and the crumb span could shrink below its shrink-0 chevron plus
 * padding, spilling the button over the next crumb. The contract:
 * every crumb/location label truncates inside its own min-w-0 span,
 * and the crumb span plus the breadcrumb bar contain their contents
 * (overflow-hidden) inside the allocated flex width.
 */
const commandCentre = tsStructure(
  readFileSync('packages/client/src/components/command-centre.tsx', 'utf8'),
);
const locationSwitcher = tsStructure(
  readFileSync('packages/client/src/components/LocationSwitcher.tsx', 'utf8'),
);

describe('top-bar breadcrumb truncation (#1826)', () => {
  test('crumb label truncates in its own min-w-0 span', () => {
    expect(commandCentre.stringLiterals).toContain('min-w-0 truncate');
    expect(commandCentre.jsxUsages).toContain('span className="min-w-0 truncate"');
  });

  test('crumb span and breadcrumb bar contain their contents', () => {
    expect(commandCentre.stringLiterals).toContain(
      'flex min-w-0 items-center gap-0.5 overflow-hidden',
    );
    expect(
      commandCentre.stringLiterals.some(
        (literal) => literal.includes('max-w-xl') && literal.includes('overflow-hidden'),
      ),
    ).toBe(true);
  });

  test('omnibar location segment label truncates and its button shrinks', () => {
    expect(locationSwitcher.stringLiterals).toContain('min-w-0 truncate');
    expect(
      locationSwitcher.stringLiterals.some(
        (literal) =>
          literal.includes('max-w-40') && literal.includes('min-w-0') && literal.includes('shrink'),
      ),
    ).toBe(true);
  });
});
