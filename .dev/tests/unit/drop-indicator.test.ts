import { describe, expect, test } from 'bun:test';
import { dropIndicatorAttrs } from '../../../packages/client/src/lib/accessibility/drop-indicator-attrs';

describe('dropIndicatorAttrs (TODO row 43 visible drop indicators)', () => {
  test('hovered target during a drag carries the indicator', () => {
    expect(dropIndicatorAttrs('files', 'code', 'files')).toEqual({
      'data-drop-indicator': '',
      'data-drop-validity': 'valid',
      'data-drop-placement': undefined,
    });
  });

  test('invalid target and insertion placement ride along (UX §9)', () => {
    expect(dropIndicatorAttrs('files', 'code', 'files', { valid: false })).toEqual({
      'data-drop-indicator': '',
      'data-drop-validity': 'invalid',
      'data-drop-placement': undefined,
    });
    expect(
      dropIndicatorAttrs('files', 'code', 'files', { placement: 'before-inline' })[
        'data-drop-placement'
      ],
    ).toBe('before-inline');
    expect(
      dropIndicatorAttrs('code', 'code', 'code', { valid: false })['data-drop-validity'],
    ).toBeUndefined();
  });

  test('dragged item itself and idle state carry no indicator', () => {
    expect(dropIndicatorAttrs('code', 'code', 'code')['data-drop-indicator']).toBeUndefined();
    expect(dropIndicatorAttrs('files', null, 'files')['data-drop-indicator']).toBeUndefined();
    expect(dropIndicatorAttrs('files', 'code', null)['data-drop-indicator']).toBeUndefined();
  });
});
