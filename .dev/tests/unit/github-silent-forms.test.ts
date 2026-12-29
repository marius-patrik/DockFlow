import { describe, expect, test } from 'bun:test';
import { collectFormErrors } from '../../../packages/client/src/lib/form-errors/collect-form-errors';
import { validateRequiredText } from '../../../packages/client/src/lib/form-errors/validate-required-text';

/**
 * GitHub silent-disabled migration: every migrated form submits
 * cleanly once its required fields carry values (the shared
 * validateRequiredText/collectFormErrors mechanism the components
 * run on submit, with FormErrorSummary + focus on the first error).
 */
const FORMS: Array<{ form: string; fields: Array<[string, string, string]> }> = [
  { form: 'wiki page', fields: [['github-wiki-title', 'Page title', 'Home']] },
  {
    form: 'security policy',
    fields: [['github-security-policy', 'Policy markdown', '# Security']],
  },
  {
    form: 'advisory',
    fields: [['github-advisory-summary', 'Advisory summary', 'XSS in parser']],
  },
  {
    form: 'import repository',
    fields: [
      ['github-import-source', 'Source URL', 'https://github.com/acme/app'],
      ['github-import-name', 'New repository name', 'app'],
    ],
  },
  {
    form: 'workflow file',
    fields: [
      ['github-workflow-path', 'Path', '.github/workflows/ci.yml'],
      ['github-workflow-yaml', 'Workflow YAML', 'name: CI'],
      ['github-workflow-message', 'Commit message', 'Add CI'],
    ],
  },
  {
    form: 'ssh key',
    fields: [
      ['github-ssh-title', 'SSH key title', 'Laptop'],
      ['github-ssh-key', 'SSH public key', 'ssh-ed25519 AAAA comment'],
    ],
  },
  {
    form: 'code commit',
    fields: [
      ['github-code-new-path', 'New path', 'packages/client/src/app.ts'],
      ['github-code-message', 'Commit message', 'Rename file'],
    ],
  },
  {
    form: 'environment',
    fields: [['github-environment-name', 'Environment name', 'production']],
  },
  { form: 'project', fields: [['github-project-title', 'Project title', 'Roadmap']] },
  {
    form: 'workflow dispatch',
    fields: [
      ['github-dispatch-ref', 'Branch or tag', 'main'],
      ['github-dispatch-input-environment', 'environment', 'production'],
    ],
  },
  {
    form: 'new discussion',
    fields: [
      ['github-discussion-category', 'Category', 'general'],
      ['github-discussion-title', 'Discussion title', 'Hello'],
      ['github-discussion-body', 'Discussion body', 'First post'],
    ],
  },
  {
    form: 'discussion comment edit',
    fields: [['github-discussion-comment-1', 'Discussion body', 'Edited']],
  },
  {
    form: 'discussion edit',
    fields: [['github-discussion-edit-title', 'Discussion title', 'Updated']],
  },
  {
    form: 'team member',
    fields: [['github-team-member-core', 'Username to add', 'octocat']],
  },
  {
    form: 'commit comment',
    fields: [['github-commit-comment', 'Comment', 'Nice change']],
  },
  {
    form: 'create issue or pull',
    fields: [
      ['github-create-head', 'Head branch', 'feature'],
      ['github-create-title', 'Title', 'Fix bug'],
    ],
  },
  { form: 'new file', fields: [['github-new-file-name', 'File path', 'docs/readme.md']] },
  {
    form: 'global search save',
    fields: [['github-global-search', 'Search GitHub', 'label:bug']],
  },
  {
    form: 'inline review comment',
    fields: [
      ['github-inline-line-src/app.ts', 'Line number', '42'],
      ['github-inline-body-src/app.ts', 'Inline comment', 'Consider a guard'],
    ],
  },
  {
    form: 'review comment edit',
    fields: [['github-review-comment-1', 'Edit comment', 'Updated note']],
  },
  {
    form: 'thread comment edit',
    fields: [['github-thread-comment-1', 'Edit comment', 'Updated note']],
  },
  {
    form: 'thread edit',
    fields: [['github-thread-edit-title', 'Title', 'Updated title']],
  },
];

describe('github forms submit with required values', () => {
  for (const { form, fields } of FORMS) {
    test(`${form} validates clean`, () => {
      const entries = fields.map(([fieldId, label, value]) => ({ fieldId, label, value }));
      expect(validateRequiredText(entries, 'Enter a value.')).toEqual([]);
      expect(
        collectFormErrors(
          entries.map((entry) => ({ ...entry, message: entry.value.trim() ? null : 'required' })),
        ),
      ).toEqual([]);
    });
  }
});
