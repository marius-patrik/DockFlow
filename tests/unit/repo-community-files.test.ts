import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, readlinkSync } from 'node:fs';
import path from 'node:path';

/**
 * Public-repo community files (TODO row 110 / issue #276): README
 * Contributing + Licence sections, PR template, and issue forms stay
 * present and consistent. The licence choice is an owner decision —
 * until a LICENSE file lands, the README must say so plainly instead
 * of implying reuse rights; once one lands, the README must name it.
 */
const root = path.join(import.meta.dir, '..', '..');
const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8');

describe('repo community files', () => {
  test('README has Contributing and Licence sections', () => {
    const readme = read('README.md');
    expect(readme).toContain('## Contributing');
    expect(readme).toContain('## Licence');
    expect(readme).toContain('.github/pull_request_template.md');
    expect(readme).toContain('.github/ISSUE_TEMPLATE/');
  });

  test('licence state in README matches LICENSE presence', () => {
    const readme = read('README.md');
    const licenceFile = ['LICENSE', 'LICENSE.md', 'LICENCE', 'COPYING'].find((name) =>
      existsSync(path.join(root, name)),
    );
    if (licenceFile) {
      expect(readme).toContain(licenceFile);
      expect(readme).not.toContain('No licence file yet');
    } else {
      expect(readme).toContain('No licence file yet');
      expect(readme).toContain('pending an owner');
    }
  });

  test('CONTRIBUTING.md resolves to the binding repo rules', () => {
    const target = readlinkSync(path.join(root, 'CONTRIBUTING.md'));
    expect(target).toBe('.agents/AGENTS.md');
    expect(read('CONTRIBUTING.md').length).toBeGreaterThan(0);
  });

  test('PR template asks for summary, verification, and PLAN update', () => {
    const template = read('.github/pull_request_template.md');
    for (const needle of [
      '## Summary',
      '## Verification',
      '.agents/PLAN.md',
      'not verified live',
      'Third-party code/assets',
    ]) {
      expect(template).toContain(needle);
    }
  });

  test('issue forms exist with name, description, and required fields', () => {
    for (const form of ['bug_report.yml', 'feature_request.yml', 'question.yml']) {
      const text = read(`.github/ISSUE_TEMPLATE/${form}`);
      expect(text).toMatch(/^name: .+/m);
      expect(text).toMatch(/^description: .+/m);
      expect(text).toContain('required: true');
      // Form element ids are unique within a form.
      const ids = [...text.matchAll(/^\s+id: (.+)$/gm)].map((m) => m[1]);
      expect(new Set(ids).size).toBe(ids.length);
    }
    expect(existsSync(path.join(root, '.github/ISSUE_TEMPLATE/config.yml'))).toBe(true);
  });
});
