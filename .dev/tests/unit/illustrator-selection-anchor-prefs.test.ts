import { describe, expect, test } from 'bun:test';
import { vectorAnchorDisplay } from '../../../packages/client/src/lib/illustrator/preferences';
import { defaultVectorPreferences } from '../../../packages/client/src/lib/illustrator/workspace';

describe('vector Selection & Anchor Display preferences', () => {
  test('catalogue defaults reproduce the stock overlay exactly', () => {
    expect(vectorAnchorDisplay(defaultVectorPreferences())).toEqual({
      anchorHalf: 3.5,
      handleHalf: 3.5,
      anchorStyle: 'square',
      handleStyle: 'round',
      anchorColor: 'var(--ring)',
      showHandles: true,
      highlightOnHover: true,
      hoverTolerancePx: 8,
    });
  });

  test('non-default size/style/colour/tolerance win', () => {
    const prefs = defaultVectorPreferences();
    prefs.selectionAnchor.anchorSize = 6;
    prefs.selectionAnchor.handleSize = 2;
    prefs.selectionAnchor.anchorStyle = 'round';
    prefs.selectionAnchor.handleStyle = 'square';
    prefs.selectionAnchor.anchorColor = '#e03131';
    prefs.selectionAnchor.tolerance = 12;
    expect(vectorAnchorDisplay(prefs)).toEqual({
      anchorHalf: 6.5,
      handleHalf: 2.5,
      anchorStyle: 'round',
      handleStyle: 'square',
      anchorColor: '#e03131',
      showHandles: true,
      highlightOnHover: true,
      hoverTolerancePx: 12,
    });
  });

  test('handles and hover highlight can be switched off', () => {
    const prefs = defaultVectorPreferences();
    prefs.selectionAnchor.showHandles = false;
    prefs.selectionAnchor.highlightOnHover = false;
    const display = vectorAnchorDisplay(prefs);
    expect(display.showHandles).toBe(false);
    expect(display.highlightOnHover).toBe(false);
  });

  test('out-of-range and junk values clamp to the catalogue ranges', () => {
    const prefs = defaultVectorPreferences();
    prefs.selectionAnchor.anchorSize = 99;
    prefs.selectionAnchor.handleSize = 0;
    prefs.selectionAnchor.tolerance = 99;
    prefs.selectionAnchor.anchorColor = 'not-a-colour';
    const display = vectorAnchorDisplay(prefs);
    expect(display.anchorHalf).toBe(12.5);
    expect(display.handleHalf).toBe(1.5);
    expect(display.hoverTolerancePx).toBe(20);
    expect(display.anchorColor).toBe('var(--ring)');
  });

  test('explicit default colour and tolerance keep stock rendering', () => {
    const prefs = defaultVectorPreferences();
    prefs.selectionAnchor.anchorColor = '#1971C2';
    prefs.selectionAnchor.tolerance = 3;
    const display = vectorAnchorDisplay(prefs);
    expect(display.anchorColor).toBe('var(--ring)');
    expect(display.hoverTolerancePx).toBe(8);
  });
});
