import { describe, expect, test } from 'bun:test';
import { toolbarButtonShowsLabel } from '../../../packages/client/src/lib/toolbar-button-label';

describe('toolbarButtonShowsLabel (verdict group D, vector labels overlap)', () => {
  test('icons mode with an icon hides the label (icon-only button)', () => {
    expect(toolbarButtonShowsLabel(false, true)).toBe(false);
  });

  test('icons mode without an icon shows the label, so the button sizes to it', () => {
    expect(toolbarButtonShowsLabel(false, false)).toBe(true);
  });

  test('icons-labels mode shows the label with or without an icon', () => {
    expect(toolbarButtonShowsLabel(true, true)).toBe(true);
    expect(toolbarButtonShowsLabel(true, false)).toBe(true);
  });
});
