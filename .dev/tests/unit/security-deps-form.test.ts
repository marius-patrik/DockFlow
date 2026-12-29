import { describe, expect, test } from 'bun:test';
import { validateRequiredText } from '../../../packages/client/src/lib/form-errors/validate-required-text';

describe('security dependencies form adoption', () => {
  test('dependency review submits with base and head refs', () => {
    expect(
      validateRequiredText(
        [
          { fieldId: 'dependency-review-base', label: 'Base ref', value: 'main' },
          { fieldId: 'dependency-review-head', label: 'Head ref', value: 'feature' },
        ],
        'required-msg',
      ),
    ).toEqual([]);
  });
  test('bypass review submits with a message', () => {
    expect(
      validateRequiredText(
        [{ fieldId: 'bypass-review-message', label: 'Review message', value: 'Approved' }],
        'required-msg',
      ),
    ).toEqual([]);
  });
  test('blank refs report the fields to focus', () => {
    expect(
      validateRequiredText(
        [
          { fieldId: 'dependency-review-base', label: 'Base ref', value: ' ' },
          { fieldId: 'dependency-review-head', label: 'Head ref', value: '' },
        ],
        'required-msg',
      ),
    ).toEqual([
      { fieldId: 'dependency-review-base', label: 'Base ref', message: 'required-msg' },
      { fieldId: 'dependency-review-head', label: 'Head ref', message: 'required-msg' },
    ]);
  });
});
