import { describe, expect, test } from 'bun:test';
import { cleanInlineAssistReply } from '../../../packages/client/src/lib/inline-ai-assist/clean-inline-assist-reply';
import { inlineAssistPrompt } from '../../../packages/client/src/lib/inline-ai-assist/inline-assist-prompt';
import { wordDiff } from '../../../packages/client/src/lib/inline-ai-assist/word-diff';

describe('inline AI assist word diff', () => {
  test('marks changed words added and removed, keeps the rest same', () => {
    const segments = wordDiff('fix the bug now', 'fix the crash now please');
    expect(segments.filter((s) => s.kind === 'removed').map((s) => s.text)).toEqual(['bug']);
    expect(segments.filter((s) => s.kind === 'added').map((s) => s.text)).toEqual([
      'crash',
      ' please',
    ]);
  });

  test('same+added reproduces the suggestion, same+removed the original', () => {
    const pairs: Array<[string, string]> = [
      ['', 'new text'],
      ['old text', ''],
      ['a b c d e', 'a x c y e f'],
      ['line one\nline two', 'line one\nline 2\nline three'],
      ['same words here', 'same words here'],
    ];
    for (const [original, suggestion] of pairs) {
      const segments = wordDiff(original, suggestion);
      expect(
        segments
          .filter((s) => s.kind !== 'removed')
          .map((s) => s.text)
          .join(''),
      ).toBe(suggestion);
      expect(
        segments
          .filter((s) => s.kind !== 'added')
          .map((s) => s.text)
          .join(''),
      ).toBe(original);
    }
  });
});

describe('inline AI assist prompt and reply cleaning', () => {
  test('each action prompts for replacement text only, carrying the field text', () => {
    for (const action of ['improve', 'shorten', 'expand'] as const) {
      const prompt = inlineAssistPrompt(action, 'hello world');
      expect(prompt).toContain('replacement text only');
      expect(prompt.endsWith('hello world')).toBe(true);
    }
    expect(inlineAssistPrompt('shorten', 'x')).toContain('concisely');
    expect(inlineAssistPrompt('expand', 'x')).toContain('Expand');
  });

  test('a fenced or quoted reply cleans to the bare replacement', () => {
    expect(cleanInlineAssistReply('```\nbetter text\n```')).toBe('better text');
    expect(cleanInlineAssistReply('"better text"')).toBe('better text');
    expect(cleanInlineAssistReply('  better text  ')).toBe('better text');
  });
});
