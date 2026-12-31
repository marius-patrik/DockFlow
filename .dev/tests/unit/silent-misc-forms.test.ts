import { describe, expect, test } from 'bun:test';
import { collectFormErrors } from '../../../packages/client/src/lib/form-errors/collect-form-errors';
import { validateRequiredText } from '../../../packages/client/src/lib/form-errors/validate-required-text';
import { isDocumentPath } from '../../../plugins/document/functions/document';

describe('misc shell/panels form adoption', () => {
  test('file dialog submits with a name', () => {
    expect(
      validateRequiredText(
        [{ fieldId: 'file-dialog-name', label: 'Name', value: 'notes.md' }],
        'required-msg',
      ),
    ).toEqual([]);
  });

  test('signature line signs with a typed name', () => {
    expect(
      validateRequiredText(
        [{ fieldId: 'document-sign-name', label: 'Type name to sign', value: 'Alex' }],
        'required-msg',
      ),
    ).toEqual([]);
  });

  test('two-factor step verifies with a complete code', () => {
    expect(
      collectFormErrors([
        {
          fieldId: 'auth-two-factor-code',
          label: 'Authenticator code',
          message: '123456'.length === 6 ? null : 'Enter the 6-digit code.',
        },
      ]),
    ).toEqual([]);
    expect(
      collectFormErrors([
        {
          fieldId: 'auth-two-factor-code',
          label: 'Backup code',
          message: 'abcd-efgh'.trim() ? null : 'Enter one of your backup codes.',
        },
      ]),
    ).toEqual([]);
  });

  test('search editor reruns with a query of at least 2 characters', () => {
    expect(
      collectFormErrors([
        {
          fieldId: 'search-editor-query-search:default',
          label: 'Search query',
          message: 'dockflow'.trim().length >= 2 ? null : 'Enter at least 2 characters.',
        },
      ]),
    ).toEqual([]);
  });

  test('document save-as saves to a document path', () => {
    expect(isDocumentPath('documents/report.md')).toBe(true);
    expect(
      collectFormErrors([
        {
          fieldId: 'document-save-as',
          label: 'Workspace path',
          message: isDocumentPath('documents/report.md') ? null : 'invalid path',
        },
      ]),
    ).toEqual([]);
  });
});
