import { describe, expect, test } from 'bun:test';
import { dropIndicatorAttrs } from '../../src/lib/accessibility/drop-indicator-attrs';

describe('dropIndicatorAttrs (TODO row 43 visible drop indicators)', () => {
  test('hovered target during a drag carries the indicator', () => {
    expect(dropIndicatorAttrs('files', 'code', 'files')).toEqual({ 'data-drop-indicator': '' });
  });

  test('dragged item itself and idle state carry no indicator', () => {
    expect(dropIndicatorAttrs('code', 'code', 'code')['data-drop-indicator']).toBeUndefined();
    expect(dropIndicatorAttrs('files', null, 'files')['data-drop-indicator']).toBeUndefined();
    expect(dropIndicatorAttrs('files', 'code', null)['data-drop-indicator']).toBeUndefined();
  });
});
