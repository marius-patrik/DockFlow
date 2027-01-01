import { describe, expect, test } from 'bun:test';
import {
  distillIssueBody,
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
    expect(first).not.toContain('implement and verify the behaviour named in the issue');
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
    expect(distilled.acceptance).toEqual(['frozen panes survive reload (the counted boxes)']);
    expect(owningChecklist({ number: 1, title: 'Sheet grid', labels: [] })).toBe('sheet.md');
  });
});
