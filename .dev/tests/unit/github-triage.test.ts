import { describe, expect, test } from 'bun:test';
import { parseInboxPrefs } from '../../../plugins/forge/functions/github-triage/parse-inbox-prefs';
import { serializeInboxPrefs } from '../../../plugins/forge/functions/github-triage/serialize-inbox-prefs';
import { triageActionForKey } from '../../../plugins/forge/functions/github-triage/triage-action-for-key';
import { TRIAGE_CORE_ACTIONS } from '../../../plugins/forge/functions/github-triage/triage-types';

const INBOX = [...TRIAGE_CORE_ACTIONS, 'done', 'read', 'save'] as const;
const THREADS = [...TRIAGE_CORE_ACTIONS, 'create'] as const;

describe('triageActionForKey', () => {
  test('maps the shared movement and open keys', () => {
    expect(triageActionForKey({ key: 'j' }, INBOX)).toBe('next');
    expect(triageActionForKey({ key: 'ArrowDown' }, INBOX)).toBe('next');
    expect(triageActionForKey({ key: 'k' }, INBOX)).toBe('previous');
    expect(triageActionForKey({ key: 'ArrowUp' }, INBOX)).toBe('previous');
    expect(triageActionForKey({ key: 'Home' }, INBOX)).toBe('first');
    expect(triageActionForKey({ key: 'End' }, INBOX)).toBe('last');
    expect(triageActionForKey({ key: 'Enter' }, INBOX)).toBe('open');
    expect(triageActionForKey({ key: 'o' }, INBOX)).toBe('open');
  });

  test('maps surface actions only where supported', () => {
    expect(triageActionForKey({ key: 'e' }, INBOX)).toBe('done');
    expect(triageActionForKey({ key: 'r' }, INBOX)).toBe('read');
    expect(triageActionForKey({ key: 's' }, INBOX)).toBe('save');
    expect(triageActionForKey({ key: 'n' }, THREADS)).toBe('create');
    expect(triageActionForKey({ key: 'e' }, THREADS)).toBeNull();
    expect(triageActionForKey({ key: 'n' }, INBOX)).toBeNull();
  });

  test('typing and modifier chords win over triage keys', () => {
    expect(triageActionForKey({ key: 'j', targetTagName: 'INPUT' }, INBOX)).toBeNull();
    expect(triageActionForKey({ key: 'e', targetTagName: 'TEXTAREA' }, INBOX)).toBeNull();
    expect(triageActionForKey({ key: 's', targetIsContentEditable: true }, INBOX)).toBeNull();
    expect(triageActionForKey({ key: 'j', ctrlKey: true }, INBOX)).toBeNull();
    expect(triageActionForKey({ key: 'j', metaKey: true }, INBOX)).toBeNull();
  });
});

describe('saved inbox prefs', () => {
  test('round-trips filter and grouping', () => {
    const prefs = { filter: 'participating' as const, groupBy: 'date' as const };
    expect(parseInboxPrefs(serializeInboxPrefs(prefs))).toEqual(prefs);
  });

  test('junk-tolerant parse falls back to unread grouped by repository', () => {
    expect(parseInboxPrefs(null)).toEqual({ filter: 'unread', groupBy: 'repo' });
    expect(parseInboxPrefs('{"filter":"bogus","groupBy":"none"}')).toEqual({
      filter: 'unread',
      groupBy: 'none',
    });
  });
});
