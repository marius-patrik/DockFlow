import { describe, expect, test } from 'bun:test';
import { validateDeployKey } from '../../../packages/client/src/components/github/validate-deploy-key';
import { validateRequiredText } from '../../../packages/client/src/lib/form-errors/validate-required-text';

const base = {
  titleLabel: 'Title',
  keyLabel: 'Public key',
  requiredMessage: 'required-msg',
  keyTooShortMessage: 'too-short-msg',
};

describe('settings-more form adoption', () => {
  test('deploy key submits with a title and a full key', () => {
    expect(
      validateDeployKey({ ...base, title: 'CI', key: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5' }),
    ).toEqual([]);
  });
  test('pages branch and transfer owner submit with values', () => {
    expect(
      validateRequiredText(
        [
          { fieldId: 'pages-branch', label: 'Branch', value: 'main' },
          { fieldId: 'transfer-new-owner', label: 'New owner', value: 'octocat' },
        ],
        'required-msg',
      ),
    ).toEqual([]);
  });
  test('blank deploy key reports the fields to focus', () => {
    expect(validateDeployKey({ ...base, title: ' ', key: 'short' })).toEqual([
      { fieldId: 'deploy-key-title', label: 'Title', message: 'required-msg' },
      { fieldId: 'deploy-key-key', label: 'Public key', message: 'too-short-msg' },
    ]);
  });
});
