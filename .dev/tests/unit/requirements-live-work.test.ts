import { describe, expect, test } from 'bun:test';
import {
  planCoverage,
  renderLiveWork,
  renderPlansCoverage,
} from '../../scripts/requirements-live-work';

describe('requirements live work', () => {
  test('one open row per issue, grouped, detail stripped, carrier preserved', () => {
    const issues = [
      { number: 7, title: 'DB slice 5: workspaces', labels: ['priority/p0'] },
      { number: 9, title: 'Explorer highlight square', labels: ['bug'] },
    ];
    const first = renderLiveWork(issues);
    expect(first).toContain('## Priority p0');
    expect(first).toContain('- [ ] Issue #7: DB workspaces — Remaining:');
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
    const coverage = [{ plan: 'alpha.md', requirements: ['alpha.md'], status: 'linked' as const }];
    const first = renderPlansCoverage(coverage);
    const existing = first.replace('| linked |', '| linked | <!-- req:plans-coverage-0004 -->');
    const changed = renderPlansCoverage(
      [{ plan: 'alpha.md', requirements: [], status: 'unmapped' as const }],
      existing,
    );
    expect(changed).toContain(
      '| `.agents/plans/alpha.md` |  | unmapped | <!-- req:plans-coverage-0004 -->',
    );
  });
});
