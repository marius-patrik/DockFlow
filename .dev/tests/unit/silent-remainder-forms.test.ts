import { describe, expect, test } from 'bun:test';
import { validateRequiredText } from '../../../packages/client/src/lib/form-errors/validate-required-text';

const required = 'This field is required.';

describe('silent-disabled remainder form adoption (TODO row 71)', () => {
  test('each remainder form submits with its valid value', () => {
    const forms = [
      ['cart-code', 'Promo code', 'DOCK10'],
      ['clarifying-other', 'Other answer', 'Something else'],
      ['doc-comment', 'Comment', 'Looks good'],
      ['file-intake-password', 'Password', 'secret'],
      ['ip-allowlist-cidr', 'CIDR range', '192.168.1.0/24'],
      ['plan-comment', 'Comment', 'Ship it'],
      ['signature-name', 'Type name to sign', 'Alex'],
      ['ghost-complete-text', 'Message', 'Hello'],
      ['sheet-review-author', 'Name', 'Alex'],
      ['sheet-review-reply', 'Reply', 'Fixed'],
    ] as const;
    for (const [fieldId, label, value] of forms) {
      expect(validateRequiredText([{ fieldId, label, value }], required)).toEqual([]);
    }
  });

  test('blank submit explains the field to focus, in field order', () => {
    expect(
      validateRequiredText(
        [
          { fieldId: 'sheet-review-author', label: 'Name', value: ' ' },
          { fieldId: 'sheet-review-reply', label: 'Reply', value: '' },
        ],
        required,
      ),
    ).toEqual([
      { fieldId: 'sheet-review-author', label: 'Name', message: required },
      { fieldId: 'sheet-review-reply', label: 'Reply', message: required },
    ]);
  });
});
