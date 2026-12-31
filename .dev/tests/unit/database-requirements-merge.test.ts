import { describe, expect, test } from 'bun:test';
import { mergeDatabaseRequirements } from '../../scripts/database-requirements-merge';

const base = [
  '# Database <!-- req:database-0001 -->',
  '',
  '**Counts (measured 2026-12-30): 1 checked / 1 open / 2 total.** <!-- req:database-0002 -->',
  'Per section (checked/open): §1 1/1.',
  '',
  '## 1. Core <!-- req:database-0003 -->',
  '',
  '- [x] Alpha box — base evidence <!-- req:database-0004 -->',
  '- [ ] Beta box <!-- req:database-0005 -->',
  '',
].join('\n');

describe('mergeDatabaseRequirements with stable req ids (issue #1814)', () => {
  test('clause union keys by req id and preserves carriers and counts id', () => {
    const ours = base.replace('base evidence', 'base evidence; ours clause');
    const theirs = base
      .replace('base evidence', 'base evidence; theirs clause')
      .replace('- [ ] Beta box', '- [x] Beta box');
    const result = mergeDatabaseRequirements(base, ours, theirs);
    expect(result.kind).toBe('resolved');
    if (result.kind !== 'resolved') return;
    expect(result.text).toContain(
      '- [x] Alpha box — base evidence; ours clause; theirs clause <!-- req:database-0004 -->',
    );
    expect(result.text).toContain('- [x] Beta box <!-- req:database-0005 -->');
    expect(result.text).toContain(
      '**Counts (measured 2026-12-30): 2 checked / 0 open / 2 total.** <!-- req:database-0002 -->',
    );
  });

  test('a retitled box still merges by id, not by title', () => {
    const ours = base.replace('Alpha box', 'Alpha box renamed');
    const theirs = base.replace('base evidence', 'base evidence; theirs clause');
    const result = mergeDatabaseRequirements(base, ours, theirs);
    expect(result.kind).toBe('resolved');
    if (result.kind !== 'resolved') return;
    expect(result.text).toContain('Alpha box renamed');
    expect(result.text).toContain('theirs clause <!-- req:database-0004 -->');
    expect(result.text.match(/database-0004/g)).toHaveLength(1);
  });
});
