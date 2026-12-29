import { describe, expect, test } from 'bun:test';
import { parseStashList } from '../../../packages/client/src/lib/git/parse-stash-list';

describe('parseStashList', () => {
  test('parses WIP and custom-message entries', () => {
    const output = [
      'stash@{0}\0On feature/x: my work in progress',
      'stash@{1}\0WIP on main: 1a2b3c4 fix the thing',
      'stash@{2}\0On main: On: colon in message',
    ].join('\n');
    expect(parseStashList(output)).toEqual([
      { index: 0, ref: 'stash@{0}', branch: 'feature/x', message: 'my work in progress' },
      { index: 1, ref: 'stash@{1}', branch: 'main', message: '1a2b3c4 fix the thing' },
      { index: 2, ref: 'stash@{2}', branch: 'main', message: 'On: colon in message' },
    ]);
  });

  test('empty and junk output yield no entries', () => {
    expect(parseStashList('')).toEqual([]);
    expect(parseStashList('\nnot a stash\nstash@{x}\0On main: nope\n')).toEqual([]);
  });
});
