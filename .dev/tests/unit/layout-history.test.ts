import { describe, expect, test } from 'bun:test';
import { parseLayoutHistory } from '@/lib/layout-history/parse-layout-history';
import {
  EMPTY_LAYOUT_HISTORY,
  recordLayoutSnapshot,
} from '@/lib/layout-history/record-layout-snapshot';
import { stepLayoutHistory } from '@/lib/layout-history/step-layout-history';

describe('layout history (time machine)', () => {
  test('records distinct arrangements and steps back and forward', () => {
    let history = EMPTY_LAYOUT_HISTORY;
    history = recordLayoutSnapshot(history, 'a');
    history = recordLayoutSnapshot(history, 'b');
    history = recordLayoutSnapshot(history, 'c');
    expect(history).toEqual({ entries: ['a', 'b', 'c'], index: 2 });

    const back = stepLayoutHistory(history, -1);
    expect(back.entry).toBe('b');
    expect(back.history.index).toBe(1);
    const forward = stepLayoutHistory(back.history, 1);
    expect(forward.entry).toBe('c');
    expect(forward.history.index).toBe(2);
  });

  test('consecutive duplicates collapse to one step', () => {
    let history = recordLayoutSnapshot(EMPTY_LAYOUT_HISTORY, 'a');
    history = recordLayoutSnapshot(history, 'a');
    history = recordLayoutSnapshot(history, 'a');
    expect(history.entries).toEqual(['a']);
  });

  test('recording after stepping back truncates the forward branch', () => {
    let history = EMPTY_LAYOUT_HISTORY;
    for (const entry of ['a', 'b', 'c']) history = recordLayoutSnapshot(history, entry);
    history = stepLayoutHistory(history, -1).history;
    history = recordLayoutSnapshot(history, 'd');
    expect(history).toEqual({ entries: ['a', 'b', 'd'], index: 2 });
  });

  test('ring keeps the newest arrangements at the cap', () => {
    let history = EMPTY_LAYOUT_HISTORY;
    for (let i = 0; i < 25; i++) history = recordLayoutSnapshot(history, `e${i}`, 20);
    expect(history.entries).toHaveLength(20);
    expect(history.entries[0]).toBe('e5');
    expect(history.entries[19]).toBe('e24');
    expect(history.index).toBe(19);
  });

  test('stepping past either end reports null and keeps position', () => {
    const history = recordLayoutSnapshot(EMPTY_LAYOUT_HISTORY, 'only');
    expect(stepLayoutHistory(history, -1)).toEqual({ history, entry: null });
    expect(stepLayoutHistory(history, 1)).toEqual({ history, entry: null });
    expect(stepLayoutHistory(EMPTY_LAYOUT_HISTORY, -1).entry).toBeNull();
  });

  test('persisted history round-trips and junk parses empty', () => {
    const history = { entries: ['a', 'b'], index: 0 };
    expect(parseLayoutHistory(JSON.stringify(history))).toEqual(history);
    expect(parseLayoutHistory(null)).toEqual(EMPTY_LAYOUT_HISTORY);
    expect(parseLayoutHistory('not json')).toEqual(EMPTY_LAYOUT_HISTORY);
    expect(parseLayoutHistory('{"entries":[1,""],"index":9}')).toEqual(EMPTY_LAYOUT_HISTORY);
    expect(parseLayoutHistory('{"entries":["a","b"],"index":99}')).toEqual({
      entries: ['a', 'b'],
      index: 1,
    });
  });
});
