import { describe, expect, test } from 'bun:test';
import { defaultVectorPreferences } from '@dockflow/plugin-vector/functions/illustrator/default-vector-preferences';
import { vectorSelectionAnchorDisplay } from '../../../plugins/vector/functions/illustrator/preferences';

describe('vector selectionAnchor preferences', () => {
  test('stock defaults reproduce the previous hardcoded overlay', () => {
    expect(vectorSelectionAnchorDisplay(defaultVectorPreferences())).toEqual({
      anchorPx: 7,
      handleRadius: 3.5,
      showHandles: true,
      highlightOnHover: true,
      anchorRound: false,
      handleRound: true,
      anchorColor: undefined,
    });
  });

  test('sizes, styles, colour and toggles follow the preference', () => {
    const prefs = defaultVectorPreferences();
    prefs.selectionAnchor = {
      ...prefs.selectionAnchor,
      anchorSize: 8,
      handleSize: 1,
      anchorStyle: 'round',
      handleStyle: 'square',
      anchorColor: '#ff0000',
      showHandles: false,
      highlightOnHover: false,
    };
    expect(vectorSelectionAnchorDisplay(prefs)).toEqual({
      anchorPx: 12,
      handleRadius: 2.5,
      showHandles: false,
      highlightOnHover: false,
      anchorRound: true,
      handleRound: false,
      anchorColor: '#ff0000',
    });
  });

  test('sizes clamp to the catalogue range and junk colour keeps the theme ring', () => {
    const prefs = defaultVectorPreferences();
    prefs.selectionAnchor.anchorSize = 99;
    prefs.selectionAnchor.handleSize = 0;
    prefs.selectionAnchor.anchorColor = 'red';
    const display = vectorSelectionAnchorDisplay(prefs);
    expect(display.anchorPx).toBe(16);
    expect(display.handleRadius).toBe(2.5);
    expect(display.anchorColor).toBeUndefined();
    prefs.selectionAnchor.anchorSize = Number.NaN;
    expect(vectorSelectionAnchorDisplay(prefs).anchorPx).toBe(7);
  });
});
