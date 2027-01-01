import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  distillIssueBody,
  liveWorkFindings,
  owningChecklist,
  planCoverage,
  renderLiveWork,
  renderPlansCoverage,
} from '../../scripts/requirements-live-work';

describe('requirements live work', () => {
  test('one open row per issue, grouped, detail stripped, carrier preserved', () => {
    const issues = [
      {
        number: 7,
        title: 'DB slice 5: workspaces',
        labels: ['priority/p0'],
        behaviour: 'Workspaces persist per account and restore on sign-in.',
        acceptance: ['workspace list survives reload'],
      },
      { number: 9, title: 'Explorer highlight square', labels: ['bug'] },
    ];
    const first = renderLiveWork(issues);
    expect(first).toContain('## Priority p0');
    expect(first).toContain('- [ ] Issue #7: DB workspaces — Remaining:');
    expect(first).toContain('Behaviour: Workspaces persist per account');
    expect(first).toContain('Acceptance: workspace list survives reload');
    expect(first).toContain('Owning checklist: data.md');
    expect(first).toContain('(issue #7)');
    const existing = first.replace('(issue #7)', '(issue #7) <!-- req:live-work-0007 -->');
    expect(renderLiveWork(issues, existing)).toContain('<!-- req:live-work-0007 -->');
  });

  test('former-plan coverage: disposition marker beats converted, unmapped named', () => {
    const coverage = planCoverage(
      ['music-x.md', 'orphan.md', 'same.md'],
      ['README.md', 'music.md', 'music-x.md', 'same.md'],
      new Map([
        ['music-x.md', 'Preserved (former plan: music-x.md; disposition: preserved)'],
        ['README.md', 'Index (former plan: README.md; disposition: semantic-successor)'],
      ]),
    );
    expect(coverage.find((c) => c.plan === 'music-x.md')).toEqual({
      plan: 'music-x.md',
      requirements: ['music-x.md'],
      status: 'preserved',
    });
    expect(coverage.find((c) => c.plan === 'README.md')?.status).toBe('semantic-successor');
    expect(coverage.find((c) => c.plan === 'same.md')?.status).toBe('converted');
    expect(coverage.find((c) => c.plan === 'orphan.md')?.status).toBe('unmapped');
  });

  test('plans coverage rows preserve req ids by plan across status changes', () => {
    const coverage = [
      { plan: 'alpha.md', requirements: ['alpha.md'], status: 'converted' as const },
    ];
    const first = renderPlansCoverage(coverage);
    const existing = first.replace(
      '| converted |',
      '| converted | <!-- req:plans-coverage-0004 -->',
    );
    const changed = renderPlansCoverage(
      [{ plan: 'alpha.md', requirements: [], status: 'unmapped' as const }],
      existing,
    );
    expect(changed).toContain('| `alpha.md` |  | unmapped | <!-- req:plans-coverage-0004 -->');
  });
  test('issue body distils to behaviour and acceptance, counts stripped', () => {
    const distilled = distillIssueBody(
      'The sheet grid must honour frozen panes on reload and keep the\n' +
        'active cell visible after sorting a large workbook.\n\n' +
        '- [ ] frozen panes survive reload (49 open boxes)\n' +
        '- [x] already done\n',
    );
    expect(distilled.behaviour).toContain('frozen panes on reload');
    expect(distilled.acceptance).toEqual(['frozen panes survive reload (open boxes)']);
    expect(owningChecklist({ number: 1, title: 'Sheet grid', labels: [] })).toBe('sheet.md');
  });

  test('templated TODO body distils scope and plain acceptance, not Files boilerplate', () => {
    const distilled = distillIssueBody(
      'Proper TODO issue.\n\n' +
        '**Files:** `.dev/tests/`, `.agents/AGENTS.md`\n\n' +
        '**Status/counts:** serial integrator direct-push, explicit enqueue, ' +
        'held/conflict handling, branch cleanup automation · Issue #577\n\n' +
        'Programme issue: #577\n\n## Acceptance\n' +
        '- Scope above complete, whole task not a fragment\n' +
        '- Positive behaviour tests pass\n',
    );
    expect(distilled.behaviour).toContain('serial integrator direct-push');
    expect(distilled.acceptance).toEqual([
      'Scope above complete, whole task not a fragment',
      'Positive behaviour tests pass',
    ]);
    expect(liveWorkFindings([{ number: 7, title: 'x', labels: [], ...distilled }])).toEqual([]);
  });

  test('programme child distils goal and scope, acceptance sections named', () => {
    const distilled = distillIssueBody(
      'Parent programme: #282 (Image parity backlog). Plans conversion step 3.\n\n' +
        '## Goal\n\nClose the open requirement boxes listed under Acceptance, ' +
        'to production grade, without regressing the implemented contract.\n\n' +
        '## Scope\n\n- The exact open boxes in the sections listed under Acceptance ' +
        'in `.agents/requirements/photoshop.md`.\n- Named remainder: EPS licence.\n\n' +
        '## Acceptance (checkable)\n\n' +
        '- [ ] `photoshop.md` § "1. File / Backstage" — open boxes at conversion\n' +
        '- [ ] Positive behaviour tests pass\n',
    );
    expect(distilled.behaviour).toContain('production grade');
    expect(distilled.behaviour).toContain('EPS licence');
    expect(distilled.acceptance[0]).toContain('File / Backstage');
    expect(liveWorkFindings([{ number: 8, title: 'x', labels: [] }])).toHaveLength(2);
  });

  test('Document contract enumerates exactly the document module files', () => {
    const requirements = path.resolve(import.meta.dir, '../../../.agents/requirements');
    const modules = readdirSync(requirements)
      .filter((file) => file.startsWith('document-') && file !== 'document-contract.md')
      .sort();
    const contract = readFileSync(path.join(requirements, 'document-contract.md'), 'utf8');
    const listed = [...contract.matchAll(/\]\((document-[a-z-]+\.md)\)/g)]
      .map((match) => match[1] ?? '')
      .sort();
    expect(listed).toEqual(modules);
  });
});
