import { describe, expect, test } from 'bun:test';
import { sheetReviewFormErrors } from '../../src/lib/sheet-review-form-errors';

const messages = {
  required: 'Enter a value.',
  invalidRef: 'Enter a cell reference like A1.',
  cellRef: 'Cell reference',
  author: 'Author',
  text: 'Comment or note text',
  reply: 'Reply',
};

describe('sheet review forms', () => {
  test('valid comment values submit with no errors', () => {
    expect(
      sheetReviewFormErrors(
        'add',
        { ref: 'B12', author: 'Patrik', text: 'Check this total', reply: '' },
        messages,
      ),
    ).toEqual([]);
  });

  test('blank add form explains every field in visual order', () => {
    const errors = sheetReviewFormErrors(
      'add',
      { ref: ' ', author: '', text: '', reply: '' },
      messages,
    );
    expect(errors.map((e) => e.fieldId)).toEqual([
      'sheet-review-ref',
      'sheet-review-author',
      'sheet-review-text',
    ]);
    expect(errors.map((e) => e.label)).toEqual([
      'Cell reference',
      'Author',
      'Comment or note text',
    ]);
  });

  test('malformed cell ref explains the expected shape', () => {
    const errors = sheetReviewFormErrors(
      'add',
      { ref: '12B', author: 'Patrik', text: 'Note', reply: '' },
      messages,
    );
    expect(errors).toEqual([
      { fieldId: 'sheet-review-ref', label: 'Cell reference', message: messages.invalidRef },
    ]);
  });

  test('valid reply submits with no errors', () => {
    expect(
      sheetReviewFormErrors(
        'reply',
        { ref: 'A1', author: 'Patrik', text: '', reply: 'Done', commentId: 'c1' },
        messages,
      ),
    ).toEqual([]);
  });

  test('blank reply explains author then reply, focusing the reply field', () => {
    const errors = sheetReviewFormErrors(
      'reply',
      { ref: 'A1', author: '', text: '', reply: ' ', commentId: 'c1' },
      messages,
    );
    expect(errors.map((e) => e.fieldId)).toEqual(['sheet-review-author', 'sheet-review-reply-c1']);
  });
});
