import { describe, expect, test } from 'bun:test';
import { collectFormErrors } from '../../../packages/client/src/lib/form-errors/collect-form-errors';
import { firstFormErrorFieldId } from '../../../packages/client/src/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '../../../packages/client/src/lib/form-errors/validate-required-text';

const required = 'Enter a value.';

describe('remaining silent-disabled forms submit with values', () => {
  test('omnibar multiline message, commit message and comment submit', () => {
    expect(
      validateRequiredText(
        [
          { fieldId: 'omnibar-input', label: 'Message', value: 'hello' },
          { fieldId: 'source-control-commit-message', label: 'Commit message', value: 'fix: x' },
          { fieldId: 'comment-body', label: 'Comment', value: 'Looks good' },
        ],
        required,
      ),
    ).toEqual([]);
  });

  test('commit with staged files reports no staged-changes error', () => {
    const errors = collectFormErrors([
      ...validateRequiredText(
        [{ fieldId: 'source-control-commit-message', label: 'Commit message', value: 'fix: x' }],
        required,
      ),
      { fieldId: 'source-control-commit', label: 'Staged changes', message: null },
    ]);
    expect(errors).toEqual([]);
    expect(firstFormErrorFieldId(errors)).toBeNull();
  });

  test('create repository and reference rename submit with names', () => {
    expect(
      validateRequiredText(
        [
          { fieldId: 'github-create-repo-name', label: 'Repository name', value: 'dockflow' },
          { fieldId: 'kicad-new-reference', label: 'New reference', value: 'R12' },
        ],
        required,
      ),
    ).toEqual([]);
  });

  test('video network, extensions and queue targets submit with values', () => {
    expect(
      validateRequiredText(
        [
          { fieldId: 'video-network-url', label: 'Stream or feed URL', value: 'https://x/m.m3u8' },
          {
            fieldId: 'video-network-upnp-url',
            label: 'UPnP device description URL',
            value: 'http://192.168.1.1/desc.xml',
          },
          { fieldId: 'video-network-sap', label: 'SAP/SDP announcement', value: 'v=0' },
          { fieldId: 'video-extension-manifest', label: 'Extension manifest JSON', value: '{}' },
          {
            fieldId: 'video-extension-resolve-url',
            label: 'Feed / playlist URL',
            value: 'https://x',
          },
          { fieldId: 'video-queue-add-target', label: 'File, folder or URL', value: '/tmp/a.mp4' },
        ],
        required,
      ),
    ).toEqual([]);
  });

  test('a blank submit names the field in the summary errors', () => {
    expect(
      validateRequiredText(
        [{ fieldId: 'video-network-url', label: 'Stream or feed URL', value: '  ' }],
        required,
      ),
    ).toEqual([{ fieldId: 'video-network-url', label: 'Stream or feed URL', message: required }]);
  });
});
