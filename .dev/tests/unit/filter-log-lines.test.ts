import { describe, expect, test } from 'bun:test';
import { filterLogLines } from '../../../packages/client/src/lib/panel-ux/filter-log-lines';

const LOG = [
  'setup',
  'build start',
  'compile ok',
  'ERROR boom',
  'retrying',
  'done',
  'cleanup',
].join('\n');

describe('filterLogLines', () => {
  test('match keeps context lines with their log line numbers', () => {
    const result = filterLogLines(LOG, 'error');
    expect(result.matchCount).toBe(1);
    expect(result.totalLines).toBe(7);
    expect(result.lines.map((line) => line.number)).toEqual([2, 3, 4, 5, 6]);
    expect(result.lines.find((line) => line.number === 4)?.match).toBe(true);
    expect(result.lines.find((line) => line.number === 3)?.match).toBe(false);
  });

  test('separate match clusters are joined by a gap row', () => {
    const log = ['hit one', 'a', 'b', 'c', 'd', 'e', 'hit two'].join('\n');
    const result = filterLogLines(log, 'hit', 1);
    expect(result.matchCount).toBe(2);
    expect(result.lines.map((line) => line.number)).toEqual([1, 2, 0, 6, 7]);
  });

  test('empty query returns the whole log numbered', () => {
    const result = filterLogLines(LOG, '  ');
    expect(result.lines).toHaveLength(7);
    expect(result.lines[6]).toEqual({ number: 7, text: 'cleanup', match: false });
  });

  test('no match returns no lines and a zero count', () => {
    const result = filterLogLines(LOG, 'zzzz');
    expect(result.lines).toEqual([]);
    expect(result.matchCount).toBe(0);
  });
});
