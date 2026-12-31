import { describe, expect, test } from 'bun:test';
import { planCoverage, renderLiveWork } from '../../scripts/requirements-live-work';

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

  test('plan coverage: linked beats family, unmapped named', () => {
    const coverage = planCoverage(
      ['document-tables.md', 'music-x.md', 'orphan.md'],
      ['document.md', 'document-tables.md', 'music.md'],
      new Map([['music.md', 'see .agents/plans/music-x.md']]),
    );
    expect(coverage.find((c) => c.plan === 'music-x.md')?.status).toBe('linked');
    expect(coverage.find((c) => c.plan === 'document-tables.md')?.status).toBe('family');
    expect(coverage.find((c) => c.plan === 'orphan.md')?.status).toBe('unmapped');
  });
});
