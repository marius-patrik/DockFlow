import { describe, expect, test } from 'bun:test';
import { checkVoice } from '../../../packages/client/src/lib/microcopy/check-voice';
import { composeErrorCopy } from '../../../packages/client/src/lib/microcopy/compose-error-copy';
import { appDiscovery } from '../../../packages/client/src/lib/personalised-start/app-discovery';
import { greetingPeriod } from '../../../packages/client/src/lib/personalised-start/greeting-period';
import { parseUsedApps } from '../../../packages/client/src/lib/personalised-start/parse-used-apps';
import { recordUsedApps } from '../../../packages/client/src/lib/personalised-start/record-used-apps';
import { shortcutOfTheDay } from '../../../packages/client/src/lib/personalised-start/shortcut-of-the-day';

describe('checkVoice', () => {
  test('flags blame, jargon and Yes/No outcomes with a plain suggestion', () => {
    expect(checkVoice('Oops, you failed').map((issue) => issue.term)).toEqual([
      'Oops',
      'you failed',
    ]);
    expect(checkVoice('Yes')[0]?.suggestion).toContain('outcome');
    expect(checkVoice('Value is null')[0]?.suggestion).toContain('user terms');
  });

  test('passes copy written to the guide', () => {
    expect(checkVoice('Delete file')).toEqual([]);
    expect(checkVoice('This panel could not load. Your draft is saved.')).toEqual([]);
    expect(checkVoice('Copied password — clears in 30 s')).toEqual([]);
  });
});

describe('composeErrorCopy', () => {
  test('answers what, why, what to do and what was preserved, in order', () => {
    expect(
      composeErrorCopy({
        what: 'This panel could not load.',
        why: 'The server did not answer.',
        action: 'Retry, or copy the report.',
        preserved: 'Your work elsewhere in Dockflow is unaffected.',
      }),
    ).toEqual([
      'This panel could not load.',
      'The server did not answer.',
      'Retry, or copy the report.',
      'Your work elsewhere in Dockflow is unaffected.',
    ]);
  });

  test('keeps the headline and preserved line when the rest is unknown', () => {
    expect(
      composeErrorCopy({ what: 'Save did not finish.', preserved: 'Your draft is saved.' }),
    ).toEqual(['Save did not finish.', 'Your draft is saved.']);
  });
});

describe('greetingPeriod', () => {
  test('maps local hours to morning, afternoon and evening', () => {
    expect(greetingPeriod(8)).toBe('morning');
    expect(greetingPeriod(13)).toBe('afternoon');
    expect(greetingPeriod(21)).toBe('evening');
    expect(greetingPeriod(2)).toBe('evening');
  });
});

describe('shortcutOfTheDay', () => {
  const commands = [{ id: 'palette.open' }, { id: 'file.save' }, { id: 'view.toggle-zen' }];

  test('is stable within a day and rotates across days', () => {
    expect(shortcutOfTheDay(commands, '2026-12-28')).toEqual(
      shortcutOfTheDay([...commands].reverse(), '2026-12-28'),
    );
    const week = new Set(
      ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'].map(
        (day) => shortcutOfTheDay(commands, day)?.id,
      ),
    );
    expect(week.size).toBeGreaterThan(1);
  });

  test('returns null for an empty catalogue', () => {
    expect(shortcutOfTheDay([], '2026-12-28')).toBeNull();
  });
});

describe('appDiscovery', () => {
  const apps = ['files', 'git', 'document', 'terminal'];

  test('counts opened apps locally and suggests the first unopened one', () => {
    expect(appDiscovery(['files', 'editor:notes.md', 'files'], apps)).toEqual({
      usedCount: 2,
      totalCount: 4,
      nextAppId: 'git',
    });
  });

  test('reports full discovery once every app has opened', () => {
    expect(appDiscovery(apps, apps)).toEqual({ usedCount: 4, totalCount: 4, nextAppId: null });
  });
});

describe('used-apps record', () => {
  const apps = ['files', 'git', 'document', 'terminal'];

  test('count only grows when the MRU evicts an app behind file tabs', () => {
    const recorded = recordUsedApps([], ['files', 'git'], apps);
    const afterEviction = recordUsedApps(recorded, ['editor:a.md', 'editor:b.md'], apps);
    expect(appDiscovery(afterEviction, apps)).toEqual({
      usedCount: 3,
      totalCount: 4,
      nextAppId: 'terminal',
    });
  });

  test('unknown ids are dropped and unchanged records keep identity', () => {
    const recorded = recordUsedApps([], ['files', 'nope', ''], apps);
    expect(recorded).toEqual(['files']);
    expect(recordUsedApps(recorded, ['files'], apps)).toBe(recorded);
  });

  test('persisted record parses defensively', () => {
    expect(parseUsedApps('["files","files",7,""]')).toEqual(['files']);
    expect(parseUsedApps('not json')).toEqual([]);
    expect(parseUsedApps(null)).toEqual([]);
  });
});

describe('microcopy voice outcomes (UX §4)', () => {
  test('success copy names the object in past tense', async () => {
    const en = (await import('../../../packages/client/src/i18n/en')).default;
    const { flattenTranslations } = await import(
      '../../../packages/client/src/lib/i18n-parity/flatten-translations'
    );
    const flat = flattenTranslations(en as never);
    expect(flat['document.uploaded']).toBe('Document uploaded');
    expect(flat['pdf.uploaded']).toBe('PDF uploaded');
    expect(flat['sheet.format.done']).toBe('Formatting applied');
    expect(flat['music.addedToLibrary']).toBe('Added to library');
    expect(flat['panelStates.fileSaved']).toBe('File saved');
    expect(flat['keychain.copied']).toBe('Copied to clipboard');
  });

  test('empty states name what is missing and the next step', async () => {
    const en = (await import('../../../packages/client/src/i18n/en')).default;
    const { flattenTranslations } = await import(
      '../../../packages/client/src/lib/i18n-parity/flatten-translations'
    );
    const flat = flattenTranslations(en as never);
    for (const key of [
      'noConversations',
      'browser.noBookmarks',
      'browser.noHistory',
      'keychain.noItems',
      'music.noPlaylists',
      'repository.wiki.noPagesYet',
    ]) {
      expect(flat[key]).toContain('—');
      expect(flat[key]?.length).toBeGreaterThan(30);
    }
  });

  test('confirmation dismissals label their outcome', async () => {
    const en = (await import('../../../packages/client/src/i18n/en')).default;
    const { flattenTranslations } = await import(
      '../../../packages/client/src/lib/i18n-parity/flatten-translations'
    );
    const flat = flattenTranslations(en as never);
    expect(flat['confirmDialog.cancel']).toBe('Keep as is');
    expect(flat['browser.keepHistory']).toBe('Keep history');
    expect(flat['keychain.keepItem']).toBe('Keep item');
    expect(flat['panelUx.keepConversation']).toBe('Keep conversation');
    expect(flat['panelUx.deleteConversationTitle']).toBe('Delete conversation?');
  });
});
