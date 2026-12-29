import { describe, expect, test } from 'bun:test';
import { validateReviewSubmission } from '../../../packages/client/src/components/github/thread-detail/validate-review-submission';

const base = { fieldId: 'review-summary', label: 'Review summary', message: 'required-msg' };

describe('validateReviewSubmission', () => {
  test('approve submits with an empty summary', () => {
    expect(validateReviewSubmission({ ...base, event: 'APPROVE', body: '' })).toEqual([]);
  });
  test('comment and request-changes submit with a summary', () => {
    expect(validateReviewSubmission({ ...base, event: 'COMMENT', body: ' Looks good ' })).toEqual(
      [],
    );
    expect(
      validateReviewSubmission({ ...base, event: 'REQUEST_CHANGES', body: 'Fix the label' }),
    ).toEqual([]);
  });
  test('comment without a summary reports the field to focus', () => {
    expect(validateReviewSubmission({ ...base, event: 'COMMENT', body: '  ' })).toEqual([
      { fieldId: 'review-summary', label: 'Review summary', message: 'required-msg' },
    ]);
  });
});
