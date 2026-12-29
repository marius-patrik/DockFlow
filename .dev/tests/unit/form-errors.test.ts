import { describe, expect, test } from 'bun:test';
import { collectFormErrors } from '../../../packages/client/src/lib/form-errors/collect-form-errors';
import { firstFormErrorFieldId } from '../../../packages/client/src/lib/form-errors/first-form-error-field-id';

describe('collectFormErrors', () => {
  test('keeps real errors in field order, trimmed', () => {
    expect(
      collectFormErrors([
        { fieldId: 'auth-email', label: 'Email', message: '  Enter a valid email. ' },
        { fieldId: 'auth-name', label: 'Name', message: null },
        { fieldId: 'auth-password', label: 'Password', message: 'Too short.' },
      ]),
    ).toEqual([
      { fieldId: 'auth-email', label: 'Email', message: 'Enter a valid email.' },
      { fieldId: 'auth-password', label: 'Password', message: 'Too short.' },
    ]);
  });

  test('valid, blank and undefined messages drop out', () => {
    expect(
      collectFormErrors([
        { fieldId: 'a', label: 'A', message: undefined },
        { fieldId: 'b', label: 'B', message: '   ' },
        { fieldId: 'c', label: 'C', message: '' },
      ]),
    ).toEqual([]);
    expect(collectFormErrors([])).toEqual([]);
  });

  test('one entry per field — first message wins', () => {
    expect(
      collectFormErrors([
        { fieldId: 'auth-email', label: 'Email', message: 'Required.' },
        { fieldId: 'auth-email', label: 'Email', message: 'Also invalid.' },
      ]),
    ).toEqual([{ fieldId: 'auth-email', label: 'Email', message: 'Required.' }]);
  });
});

describe('firstFormErrorFieldId', () => {
  test('first invalid field in visual order', () => {
    const errors = collectFormErrors([
      { fieldId: 'auth-email', label: 'Email', message: null },
      { fieldId: 'auth-password', label: 'Password', message: 'Too short.' },
      { fieldId: 'auth-name', label: 'Name', message: 'Required.' },
    ]);
    expect(firstFormErrorFieldId(errors)).toBe('auth-password');
  });

  test('valid form focuses nothing', () => {
    expect(firstFormErrorFieldId([])).toBeNull();
  });
});
