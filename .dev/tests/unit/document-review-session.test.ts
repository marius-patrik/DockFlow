import { describe, expect, test } from 'bun:test';
import { adjacentRevisionIndex } from '../../../packages/client/src/lib/document/adjacent-revision-index';
import { applyProofingAction } from '../../../packages/client/src/lib/document/apply-proofing-action';
import { detectProofingLanguage } from '../../../packages/client/src/lib/document/detect-proofing-language';
import { normalizeProofingSession } from '../../../packages/client/src/lib/document/normalize-proofing-session';
import { normalizeProtectionSession } from '../../../packages/client/src/lib/document/normalize-protection-session';
import { DEFAULT_PROOFING_SESSION } from '../../../packages/client/src/lib/document/review-session';
import { authorColour } from '../../../packages/client/src/lib/document/review-session-author-colour';
import { runProofingCheck } from '../../../packages/client/src/lib/document/run-proofing-check';
import { settleComparedRevision } from '../../../packages/client/src/lib/document/settle-compared-revision';
import { splitReadAloudSentences } from '../../../packages/client/src/lib/document/split-read-aloud-sentences';
import { startProtection } from '../../../packages/client/src/lib/document/start-protection';
import { stopProtection } from '../../../packages/client/src/lib/document/stop-protection';
import { translateGlossary } from '../../../packages/client/src/lib/document/translate-glossary';

describe('document review session §9', () => {
  test('detects proofing language', () => {
    expect(detectProofingLanguage('The document and the review are for you.').language).toBe('en');
    expect(detectProofingLanguage('Dokument je na stole a je to pro tebe.').language).toBe('cs');
    expect(detectProofingLanguage('12345').language).toBe('und');
  });

  test('check scopes: selection, recheck resurfaces ignore-all, no-proof runs', () => {
    const paragraphs = ['Teh cat sat.', 'Teh dog ran.'];
    const options = { ...DEFAULT_PROOFING_SESSION, ignoreAll: ['teh'] };
    expect(runProofingCheck(paragraphs, options).issues).toHaveLength(0);
    expect(runProofingCheck(paragraphs, options, { kind: 'recheck' }).issues.length).toBe(2);
    const selection = runProofingCheck(paragraphs, DEFAULT_PROOFING_SESSION, {
      kind: 'selection',
      fromParagraph: 1,
      toParagraph: 1,
    });
    expect(selection.issues.every((i) => i.paragraph === 1)).toBe(true);
    const noProof = runProofingCheck(paragraphs, {
      ...DEFAULT_PROOFING_SESSION,
      noProofRuns: [0, 1],
    });
    expect(noProof.issues).toHaveLength(0);
  });

  test('per-language rule toggles, confused words, exclude dictionary', () => {
    const text = ['Their is a teh problem with synergy.'];
    const base = runProofingCheck(text, {
      ...DEFAULT_PROOFING_SESSION,
      excludeWords: ['synergy'],
    });
    expect(base.issues.some((i) => i.rule === 'confused-word')).toBe(true);
    expect(base.issues.some((i) => i.rule === 'exclude-dictionary')).toBe(true);
    const toggled = runProofingCheck(text, {
      ...DEFAULT_PROOFING_SESSION,
      disabledRules: { en: ['misspelling', 'confused-word'] },
    });
    expect(toggled.issues.some((i) => i.rule === 'misspelling')).toBe(false);
    expect(toggled.issues.some((i) => i.rule === 'confused-word')).toBe(false);
  });

  test('proofing actions: ignore-all, dictionary, change-all spans', () => {
    const paragraphs = ['Teh cat.', 'Teh dog, teh bird.'];
    const issue = runProofingCheck(paragraphs, DEFAULT_PROOFING_SESSION).issues[0] as never;
    const ignored = applyProofingAction(paragraphs, issue, 'ignore-all', DEFAULT_PROOFING_SESSION);
    expect(ignored.options.ignoreAll).toContain('teh');
    const added = applyProofingAction(
      paragraphs,
      issue,
      'add-to-dictionary',
      DEFAULT_PROOFING_SESSION,
    );
    expect(added.options.customWords).toContain('teh');
    const changed = applyProofingAction(paragraphs, issue, 'change-all', DEFAULT_PROOFING_SESSION);
    expect(changed.replacements).toHaveLength(3);
    expect(changed.replacements.every((r) => r.fix === 'The')).toBe(true);
  });

  test('change navigation wraps; author colour deterministic', () => {
    const revisions = [{ id: 'a' }, { id: 'b' }] as never[];
    expect(adjacentRevisionIndex(revisions, -1, 1)).toBe(0);
    expect(adjacentRevisionIndex(revisions, 1, 1)).toBe(0);
    expect(adjacentRevisionIndex(revisions, 0, -1)).toBe(1);
    expect(authorColour('Ada')).toBe(authorColour('Ada'));
  });

  test('settle compared revision accept/reject', () => {
    const revisions = [
      { id: '1', kind: 'insert', author: 'a', createdAt: 1, text: 'new', detail: '' },
      { id: '2', kind: 'delete', author: 'a', createdAt: 2, text: 'old', detail: '' },
    ] as never[];
    expect(settleComparedRevision(revisions, '1', 'accept').appliedText).toBe('new');
    expect(settleComparedRevision(revisions, '2', 'reject').appliedText).toBe('old');
    expect(settleComparedRevision(revisions, '1', 'accept').revisions).toHaveLength(1);
  });

  test('read aloud sentences and glossary translation', () => {
    const sentences = splitReadAloudSentences('Hello world. How are you? Fine!');
    expect(sentences.map((s) => s.text)).toEqual(['Hello world.', 'How are you?', 'Fine!']);
    const translated = translateGlossary('Hello document xyzzy', 'en', 'cs');
    expect(translated.text).toBe('Ahoj dokument xyzzy');
    expect(translated.unknown).toEqual(['xyzzy']);
    expect(translateGlossary('Ahoj', 'cs', 'en').text).toBe('Hello');
  });

  test('protection session password gate; junk-tolerant normalisation', () => {
    const session = startProtection(normalizeProtectionSession({ mode: 'read-only' }), 'secret');
    expect(session.enforcing).toBe(true);
    expect(stopProtection(session, 'wrong').stopped).toBe(false);
    expect(stopProtection(session, 'secret').stopped).toBe(true);
    expect(
      normalizeProofingSession({ selectionLanguage: 'xx', noProofRuns: [-1, 2] }),
    ).toMatchObject({
      selectionLanguage: 'und',
      noProofRuns: [2],
    });
  });
});
