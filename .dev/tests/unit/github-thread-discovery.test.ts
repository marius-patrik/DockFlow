import { describe, expect, test } from 'bun:test';
import { buildThreadSearchQuery } from '../../../packages/client/src/lib/build-thread-search-query';
import { hasThreadFilters } from '../../../packages/client/src/lib/has-thread-filters';
import { missingRequiredFields } from '../../../packages/client/src/lib/missing-required-fields';
import { parseIssueForm } from '../../../packages/client/src/lib/parse-issue-form';
import { parseMarkdownTemplate } from '../../../packages/client/src/lib/parse-markdown-template';
import { parseTemplateConfig } from '../../../packages/client/src/lib/parse-template-config';
import { renderIssueFormBody } from '../../../packages/client/src/lib/render-issue-form-body';

describe('thread search query', () => {
  test('issue filters compile to search syntax, spaces quoted', () => {
    expect(
      buildThreadSearchQuery({
        kind: 'issue',
        owner: 'octo',
        repo: 'demo',
        state: 'open',
        label: 'good first issue',
        assignee: 'username',
        author: 'mona',
        mentioned: 'hubot',
        milestone: 'v1.0',
        query: 'crash in:title',
      }),
    ).toBe(
      'repo:octo/demo is:issue is:open label:"good first issue" assignee:username author:mona mentions:hubot milestone:v1.0 crash in:title',
    );
  });
  test('pull filters add reviewer/draft/merged; all-state omits is:', () => {
    expect(
      buildThreadSearchQuery({
        kind: 'pull',
        owner: 'octo',
        repo: 'demo',
        state: 'all',
        reviewer: 'mona',
        draft: false,
        merged: true,
      }),
    ).toBe('repo:octo/demo is:pr review-requested:mona draft:false is:merged');
  });
  test('hasThreadFilters ignores blanks', () => {
    expect(hasThreadFilters({ query: '  ', label: '' })).toBe(false);
    expect(hasThreadFilters({ author: 'mona' })).toBe(true);
    expect(hasThreadFilters({ draft: false })).toBe(true);
  });
});

const FORM = `name: Bug report
description: File a bug
title: "[Bug]: "
labels: ["bug", "triage"]
assignees:
  - mona
body:
  - type: markdown
    attributes:
      value: |
        Thanks for reporting!
        Please be specific.
  - type: textarea
    id: what-happened
    attributes:
      label: What happened?
      description: Tell us what you see
      placeholder: It crashed when...
    validations:
      required: true
  - type: dropdown
    id: version
    attributes:
      label: Version
      multiple: true
      options:
        - 1.0
        - 2.0
  - type: checkboxes
    id: terms
    attributes:
      label: Code of Conduct
      options:
        - label: I agree to follow it
    validations:
      required: true
`;

describe('issue form parsing', () => {
  test('top-level, fields, options, required, block scalar', () => {
    const template = parseIssueForm('.github/ISSUE_TEMPLATE/bug.yml', FORM);
    expect(template.name).toBe('Bug report');
    expect(template.title).toBe('[Bug]: ');
    expect(template.labels).toEqual(['bug', 'triage']);
    expect(template.assignees).toEqual(['mona']);
    expect(template.form).toBe(true);
    expect(template.fields).toHaveLength(4);
    expect(template.fields[0]?.label).toContain('Thanks for reporting!');
    expect(template.fields[1]).toMatchObject({
      id: 'what-happened',
      type: 'textarea',
      label: 'What happened?',
      required: true,
    });
    expect(template.fields[2]?.options).toEqual(['1.0', '2.0']);
    expect(template.fields[2]?.multiple).toBe(true);
    expect(template.fields[3]?.options).toEqual(['I agree to follow it']);
  });
  test('render + required validation', () => {
    const template = parseIssueForm('bug.yml', FORM);
    expect(missingRequiredFields(template, {})).toEqual(['What happened?', 'Code of Conduct']);
    const body = renderIssueFormBody(template, {
      'what-happened': 'It crashed',
      version: ['1.0', '2.0'],
      terms: ['I agree to follow it'],
    });
    expect(body).toContain('### What happened?\n\nIt crashed');
    expect(body).toContain('### Version\n\n1.0, 2.0');
    expect(body).toContain('- [x] I agree to follow it');
    expect(renderIssueFormBody(template, {})).toContain('_No response_');
  });
});

describe('markdown templates + config', () => {
  test('frontmatter and body split', () => {
    const template = parseMarkdownTemplate(
      '.github/ISSUE_TEMPLATE/feature.md',
      '---\nname: Feature request\nabout: Suggest an idea\ntitle: "[Feature] "\nlabels: enhancement\n---\n\n## Problem\n\nDescribe it.\n',
    );
    expect(template.name).toBe('Feature request');
    expect(template.description).toBe('Suggest an idea');
    expect(template.labels).toEqual(['enhancement']);
    expect(template.body).toContain('## Problem');
    expect(template.form).toBe(false);
  });
  test('no frontmatter falls back to filename (PR template)', () => {
    const template = parseMarkdownTemplate(
      '.github/pull_request_template.md',
      '## Summary\n\nWhat changed?\n',
    );
    expect(template.name).toBe('pull_request_template');
    expect(template.body).toContain('## Summary');
  });
  test('config blank issues + contact links', () => {
    const config = parseTemplateConfig(
      'blank_issues_enabled: false\ncontact_links:\n  - name: Discussions\n    url: https://github.com/octo/demo/discussions\n    about: Ask questions here\n',
    );
    expect(config.blankIssuesEnabled).toBe(false);
    expect(config.contactLinks).toEqual([
      {
        name: 'Discussions',
        url: 'https://github.com/octo/demo/discussions',
        about: 'Ask questions here',
      },
    ]);
  });
});
