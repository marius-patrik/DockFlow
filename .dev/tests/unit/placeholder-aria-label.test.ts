import { describe, expect, test } from 'bun:test';
import { placeholderAriaLabel } from '../../../packages/client/src/lib/microcopy/placeholder-aria-label';

describe('placeholderAriaLabel', () => {
  test('a placeholder-only field keeps its name after typing starts', () => {
    expect(placeholderAriaLabel({ placeholder: 'Search files…' })).toBe('Search files');
    expect(placeholderAriaLabel({ placeholder: '  Speaker notes  ' })).toBe('Speaker notes');
  });

  test('an explicit accessible name is the name that stands', () => {
    expect(
      placeholderAriaLabel({ placeholder: 'Search…', ariaLabel: 'Search the workspace' }),
    ).toBeUndefined();
    expect(
      placeholderAriaLabel({ placeholder: 'Search…', ariaLabelledBy: 'search-heading' }),
    ).toBeUndefined();
  });

  test('a field with an id keeps its visible label as its name', () => {
    expect(
      placeholderAriaLabel({ placeholder: 'you@email.com', id: 'auth-email' }),
    ).toBeUndefined();
  });

  test('example placeholders show a value shape and name nothing', () => {
    expect(placeholderAriaLabel({ placeholder: 'e.g. 2.39:1' })).toBeUndefined();
    expect(placeholderAriaLabel({ placeholder: 'https://…' })).toBeUndefined();
    expect(placeholderAriaLabel({ placeholder: '   ' })).toBeUndefined();
    expect(placeholderAriaLabel({})).toBeUndefined();
  });
});
