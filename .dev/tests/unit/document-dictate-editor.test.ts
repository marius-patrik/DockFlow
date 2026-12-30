import { describe, expect, test } from 'bun:test';
import { dictationCommandHelp } from '../../../packages/client/src/lib/document/dictation-command-help';
import { dictationLanguages } from '../../../packages/client/src/lib/document/dictation-languages';
import { dictationPlainText } from '../../../packages/client/src/lib/document/dictation-plain-text';
import { parseDictation } from '../../../packages/client/src/lib/document/parse-dictation';
import { analyzeProofing } from '../../../packages/client/src/lib/document/proofing';

describe('dictation commands', () => {
  test('english punctuation attaches and capitalises the next sentence', () => {
    const { segments } = parseDictation('hello world period how are you question mark', {
      capitalizeFirst: true,
    });
    expect(dictationPlainText(segments)).toBe('Hello world. How are you?');
  });

  test('new paragraph, scratch that, literal escape', () => {
    const { segments } = parseDictation(
      'first line new paragraph literal period is a word scratch that done',
    );
    expect(segments).toEqual([
      { kind: 'text', text: 'first line' },
      { kind: 'action', action: 'new-paragraph' },
      { kind: 'text', text: 'Period is a word' },
      { kind: 'action', action: 'delete-sentence' },
      { kind: 'text', text: 'done' },
    ]);
  });

  test('slovak and czech commands', () => {
    expect(dictationPlainText(parseDictation('ahoj svet bodka ako sa máš otáznik').segments)).toBe(
      'ahoj svet. Ako sa máš?',
    );
    expect(dictationPlainText(parseDictation('dobrý den čárka jak se máš otazník').segments)).toBe(
      'dobrý den, jak se máš?',
    );
  });

  test('quotes and parentheses glue, all caps next', () => {
    const { segments } = parseDictation(
      'she said open quote hello close quote open parenthesis quietly close parenthesis period all caps nato',
    );
    expect(dictationPlainText(segments)).toBe('she said “hello” (quietly). NATO');
  });

  test('languages and help cover en/cs/sk', () => {
    expect(dictationLanguages().map((l) => l.code)).toContain('sk-SK');
    expect(dictationCommandHelp('sk')[0]![0]).toContain('bodka');
    expect(dictationCommandHelp('cs')[0]![0]).toContain('tečka');
    expect(dictationCommandHelp('en')[0]![0]).toContain('period');
  });
});

describe('editor proofing', () => {
  test('categories, fixes and score', () => {
    const result = analyzeProofing([
      "Teh the the report  is ready . in order to finish , we don't wait",
    ]);
    const rules = result.issues.map((issue) => issue.rule);
    expect(rules).toContain('misspelling');
    expect(rules).toContain('repeated-word');
    expect(rules).toContain('double-space');
    expect(rules).toContain('space-before-punctuation');
    expect(rules).toContain('filler');
    expect(rules).toContain('contraction');
    expect(rules).toContain('sentence-capital');
    expect(result.categories).toHaveLength(7);
    expect(result.score).toBeLessThan(100);
    const spelling = result.issues.find((issue) => issue.rule === 'misspelling');
    expect(spelling?.fix).toBe('The');
  });

  test('clean text scores 100 with no issues', () => {
    const result = analyzeProofing(['The report is ready. We will send it today.']);
    expect(result.issues).toEqual([]);
    expect(result.score).toBe(100);
    expect(result.wordCount).toBe(9);
  });

  test('long sentence, unbalanced quotes, missing final punctuation', () => {
    const long = `${'word '.repeat(35).trim()}.`;
    const result = analyzeProofing([long, 'She said “hello and kept talking for a while']);
    const rules = result.issues.map((issue) => issue.rule);
    expect(rules).toContain('long-sentence');
    expect(rules).toContain('unbalanced');
    expect(rules).toContain('missing-final-punctuation');
  });

  test('empty document is a perfect score', () => {
    expect(analyzeProofing([])).toEqual({
      score: 100,
      wordCount: 0,
      categories: expect.arrayContaining([{ category: 'grammar', count: 0 }]),
      issues: [],
    });
  });
});
