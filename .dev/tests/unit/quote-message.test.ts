import { describe, expect, test } from 'bun:test';
import { quoteMessage } from '../../../packages/client/src/lib/panel-ux/quote-message';

describe('quoteMessage', () => {
  test('quotes every line and leaves room for the reply', () => {
    expect(quoteMessage('', 'first line\nsecond line')).toBe('> first line\n> second line\n\n');
  });

  test('blank lines inside the quote stay quoted', () => {
    expect(quoteMessage('', 'para one\n\npara two')).toBe('> para one\n>\n> para two\n\n');
  });

  test('existing draft is preserved above the quote', () => {
    expect(quoteMessage('my reply so far', 'quoted text')).toBe(
      'my reply so far\n\n> quoted text\n\n',
    );
  });

  test('empty message text leaves the draft untouched', () => {
    expect(quoteMessage('keep me', '   ')).toBe('keep me');
  });
});
