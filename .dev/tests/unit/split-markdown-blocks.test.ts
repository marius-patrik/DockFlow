import { describe, expect, test } from 'bun:test';
import { splitMarkdownBlocks } from '@dockflow/plugin-document/functions/split-markdown-blocks';

describe('splitMarkdownBlocks', () => {
  test('paragraphs, headings and lists split on blank lines', () => {
    expect(splitMarkdownBlocks('# Title\n\nFirst para.\n\n- one\n- two\n\nLast.')).toEqual([
      '# Title',
      'First para.',
      '- one\n- two',
      'Last.',
    ]);
  });

  test('blank lines inside a fenced code block stay in the block', () => {
    const text = 'Intro.\n\n```ts\nconst a = 1;\n\nconst b = 2;\n```\n\nOutro.';
    expect(splitMarkdownBlocks(text)).toEqual([
      'Intro.',
      '```ts\nconst a = 1;\n\nconst b = 2;\n```',
      'Outro.',
    ]);
  });

  test('an unclosed streaming fence runs to the end as one block', () => {
    expect(splitMarkdownBlocks('Intro.\n\n```ts\nconst a = 1;\n\nconst b')).toEqual([
      'Intro.',
      '```ts\nconst a = 1;\n\nconst b',
    ]);
  });

  test('a loose ordered list stays one block so numbering continues', () => {
    expect(splitMarkdownBlocks('1. first\n\n2. second\n\nDone.')).toEqual([
      '1. first\n\n2. second',
      'Done.',
    ]);
  });

  test('consecutive blockquote paragraphs stay one block', () => {
    expect(splitMarkdownBlocks('> one\n\n> two\n\nAfter.')).toEqual(['> one\n\n> two', 'After.']);
  });

  test('appending tokens leaves every earlier block byte-identical', () => {
    const full = '# Title\n\nFirst paragraph here.\n\n- one\n- two\n\nFinal words stream in';
    const settled = splitMarkdownBlocks(full);
    for (let length = 1; length <= full.length; length++) {
      const partial = splitMarkdownBlocks(full.slice(0, length));
      // Every block except the streaming tail already equals its
      // settled form — the invariant memoised rendering relies on.
      for (let index = 0; index < partial.length - 1; index++) {
        expect(partial[index]).toBe(settled[index]);
      }
    }
  });

  test('empty and blank-only text produce no blocks', () => {
    expect(splitMarkdownBlocks('')).toEqual([]);
    expect(splitMarkdownBlocks('\n\n  \n')).toEqual([]);
  });
});
