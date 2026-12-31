import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, readlinkSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '@/lib/parse-yaml';

/**
 * Public-repo community files: README Contributing + Licence
 * sections, PR template, and issue forms stay present and
 * consistent. Assertions run on parsed structure — markdown
 * headings, code-span paths, link targets, YAML form fields —
 * not on raw text snippets.
 */
const root = path.join(import.meta.dir, '..', '..', '..');
const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8');

/** Parsed markdown: level-2 headings, code spans, link targets. */
function markdown(rel: string) {
  const text = read(rel);
  return {
    headings: [...text.matchAll(/^## (.+)$/gm)].map((match) => match[1]),
    codeSpans: [...text.matchAll(/`([^`\n]+)`/g)].map((match) => match[1]),
    links: [...text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)].map((match) => match[1]),
  };
}

describe('repo community files', () => {
  test('README links the contribution routes', () => {
    const readme = markdown('README.md');
    expect(readme.headings).toContain('Contributing');
    expect(readme.headings).toContain('Licence');
    expect(readme.codeSpans).toContain('.github/pull_request_template.md');
    expect(readme.codeSpans).toContain('.github/ISSUE_TEMPLATE/');
  });

  test('licence state in README matches LICENSE presence', () => {
    const readme = markdown('README.md');
    const licenceFile = ['LICENSE', 'LICENSE.md', 'LICENCE', 'COPYING'].find((name) =>
      existsSync(path.join(root, name)),
    );
    if (licenceFile) {
      expect(readme.links).toContain(licenceFile);
    } else {
      // No licence file: README must not imply reuse rights by
      // naming a licence that does not exist.
      expect(readme.headings.filter((heading) => heading === 'Licence')).toEqual([]);
    }
  });

  test('CONTRIBUTING.md resolves to the binding repo rules', () => {
    const target = readlinkSync(path.join(root, 'CONTRIBUTING.md'));
    expect(target).toBe('.agents/AGENTS.md');
    expect(markdown('CONTRIBUTING.md').headings.length).toBeGreaterThan(0);
  });

  test('PR template has sections and points at the work list', () => {
    const template = markdown('.github/pull_request_template.md');
    expect(template.headings).toEqual(['Summary', 'Scope', 'Verification', 'Notes']);
    expect(template.codeSpans).toContain('.agents/AGENTS.md');
  });

  test('issue forms parse with name, description, and required fields', () => {
    const forms = [
      'bug_report.yml',
      'feature_request.yml',
      'question.yml',
      'request.yml',
      'translation.yml',
    ];
    for (const form of forms) {
      const parsed = parseYaml<{
        name?: string;
        description?: string;
        body?: { id?: string; attributes?: unknown; validations?: { required?: boolean } }[];
      }>(read(`.github/ISSUE_TEMPLATE/${form}`));
      expect(typeof parsed.name).toBe('string');
      expect(parsed.name?.length).toBeGreaterThan(0);
      expect(typeof parsed.description).toBe('string');
      expect(parsed.description?.length).toBeGreaterThan(0);
      const fields = (parsed.body ?? []).filter((entry) => entry.id);
      const ids = fields.map((entry) => entry.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(fields.some((entry) => entry.validations?.required === true)).toBe(true);
    }
    expect(existsSync(path.join(root, '.github/ISSUE_TEMPLATE/config.yml'))).toBe(true);
  });
});
