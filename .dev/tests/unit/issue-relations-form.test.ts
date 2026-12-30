import { describe, expect, test } from 'bun:test';
import { parseIssueReference } from '@dockflow/lib/github-issue-relations';
import { validateRequiredText } from '../../../packages/client/src/lib/form-errors/validate-required-text';
import { parseIssueReference } from '../../../plugins/forge/functions/github-issue-relations';

describe('issue relations form adoption', () => {
  test('adding an existing sub-issue submits with a reference', () => {
    expect(
      validateRequiredText(
        [{ fieldId: 'issue-relations-add-ref', label: 'Existing issue', value: '#12' }],
        'required-msg',
      ),
    ).toEqual([]);
    expect(parseIssueReference('#12', { owner: 'acme', repo: 'app' })).toEqual({
      owner: 'acme',
      repo: 'app',
      number: 12,
    });
  });

  test('creating a sub-issue submits with a title', () => {
    expect(
      validateRequiredText(
        [
          {
            fieldId: 'issue-relations-new-sub-title',
            label: 'New sub-issue title',
            value: 'Follow-up work',
          },
        ],
        'required-msg',
      ),
    ).toEqual([]);
  });

  test('transferring an issue submits with a target repository', () => {
    expect(
      validateRequiredText(
        [
          {
            fieldId: 'issue-relations-transfer-target',
            label: 'Transfer target',
            value: 'acme/other',
          },
        ],
        'required-msg',
      ),
    ).toEqual([]);
  });
});
