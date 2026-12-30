import { describe, expect, test } from 'bun:test';
import { describeSessionDevice } from '../../../packages/client/src/lib/auth-form/describe-session-device';
import { hasUnseenWhatsNew } from '../../../packages/client/src/lib/help/has-unseen-whats-new';
import { LATEST_WHATS_NEW_DATE } from '../../../packages/client/src/lib/help/latest-whats-new-date';
import { unseenWhatsNewSinceDate } from '../../../packages/client/src/lib/help/unseen-whats-new-since-date';
import { WHATS_NEW } from '../../../packages/client/src/lib/help/whats-new';
import { advanceChordCapture } from '../../../packages/client/src/lib/keybinding-conflict/advance-chord-capture';
import { compareLocaleText } from '../../../packages/client/src/lib/locale-text/compare-locale-text';
import { layoutKeyLabel } from '../../../packages/client/src/lib/locale-text/layout-key-label';
import { formatCurrency } from '../../../packages/client/src/lib/number-format/format-currency';
import { buildProfileImportReport } from '../../../packages/client/src/lib/profile-import/build-profile-import-report';
import { appendSettingsHistory } from '../../../packages/client/src/lib/settings-history/append-settings-history';
import { parseSettingsHistory } from '../../../packages/client/src/lib/settings-history/settings-history-parse-settings-history';
import { buildPrintableShortcutSheet } from '../../../packages/client/src/lib/shortcut-sheet/build-printable-shortcut-sheet';
import { emptyThemeEditHistory } from '../../../packages/client/src/lib/theme-var-editor/empty-theme-edit-history';
import { recordThemeEdit } from '../../../packages/client/src/lib/theme-var-editor/record-theme-edit';
import { redoThemeEdit } from '../../../packages/client/src/lib/theme-var-editor/redo-theme-edit';
import { undoThemeEdit } from '../../../packages/client/src/lib/theme-var-editor/undo-theme-edit';

describe('numeric commit explanation (§15 never silent clamp)', () => {
  test('clamp to max is explained with entered and landed values', () => {
    expect(explainNumericCommit('999', { min: 0, max: 100 })).toEqual({
      value: 100,
      entered: 999,
      adjustment: 'clamped-to-max',
    });
  });
  test('clamp to min and step snap are distinguished', () => {
    expect(explainNumericCommit('-5', { min: 0, max: 100 })?.adjustment).toBe('clamped-to-min');
    expect(explainNumericCommit('7', { min: 0, max: 100, step: 5 })).toEqual({
      value: 5,
      entered: 7,
      adjustment: 'snapped-to-step',
    });
  });
  test('as-typed commits carry no adjustment; junk is null', () => {
    expect(explainNumericCommit('42', { min: 0, max: 100 })?.adjustment).toBeNull();
    expect(explainNumericCommit('abc', {})).toBeNull();
  });
});

describe('chord capture (§15 keybindings)', () => {
  test('two strokes commit a chord; Enter commits single; Esc cancels', () => {
    const first = advanceChordCapture({ phase: 'awaiting-first' }, { stroke: 'mod+k' });
    expect(first).toEqual({
      kind: 'pending',
      state: { phase: 'awaiting-second', firstStroke: 'mod+k' },
    });
    if (first.kind !== 'pending') throw new Error('expected pending');
    expect(advanceChordCapture(first.state, { stroke: 'mod+s' })).toEqual({
      kind: 'commit',
      binding: 'mod+k mod+s',
    });
    expect(advanceChordCapture(first.state, { key: 'Enter' })).toEqual({
      kind: 'commit',
      binding: 'mod+k',
    });
    expect(advanceChordCapture(first.state, { key: 'Escape' })).toEqual({ kind: 'cancel' });
    expect(advanceChordCapture({ phase: 'awaiting-first' }, { key: 'Enter' }).kind).toBe('pending');
  });
});

describe('printable cheat sheet (§15)', () => {
  test('standalone document, escaped labels, customised marked', () => {
    const html = buildPrintableShortcutSheet(
      [
        {
          category: 'View',
          entries: [
            {
              id: 'x',
              label: '<b>Zoom</b>',
              category: 'View',
              binding: 'mod+=',
              bindingLabel: 'Ctrl+=',
              overridden: true,
            },
          ],
        },
      ],
      'Keyboard shortcuts',
    );
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('&lt;b&gt;Zoom&lt;/b&gt; *');
    expect(html).toContain('Ctrl+=');
    expect(html.match(/<script/g) ?? []).toEqual([]);
  });
});

describe('theme edit history (§15 undo)', () => {
  test('undo/redo round-trip, fresh edit clears redo, duplicates collapse', () => {
    const same = (a: number, b: number) => a === b;
    let history = emptyThemeEditHistory<number>();
    history = recordThemeEdit(history, 1, same);
    history = recordThemeEdit(history, 1, same);
    expect(history.past).toEqual([1]);
    const undone = undoThemeEdit(history, 2);
    expect(undone?.value).toBe(1);
    if (!undone) throw new Error('expected undo');
    expect(redoThemeEdit(undone.history, 1)?.value).toBe(2);
    const branched = recordThemeEdit(undone.history, 1, same);
    expect(branched.future).toEqual([]);
    expect(undoThemeEdit(emptyThemeEditHistory<number>(), 1)).toBeNull();
  });
});

describe('whats-new unseen (§16 on-update badge)', () => {
  test('first run badges nothing; later entries badge; latest date pinned', () => {
    expect(unseenWhatsNewSinceDate(WHATS_NEW, null)).toEqual([]);
    expect(hasUnseenWhatsNew('2026-12-29', null)).toBe(false);
    expect(hasUnseenWhatsNew('2026-12-29', '2026-12-28')).toBe(true);
    expect(hasUnseenWhatsNew('2026-12-28', '2026-12-28')).toBe(false);
    const unseen = unseenWhatsNewSinceDate(WHATS_NEW, '2000-01-01');
    expect(unseen.length).toBe(WHATS_NEW.length);
    expect(WHATS_NEW[0]?.date).toBe(LATEST_WHATS_NEW_DATE);
  });
});

describe('sessions device label (§17)', () => {
  test('browser and OS named; unknown stays honest', () => {
    expect(
      describeSessionDevice(
        'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/130.0 Safari/537.36',
      ),
    ).toBe('Chrome on Windows');
    expect(describeSessionDevice('Mozilla/5.0 (Macintosh) Firefox/128.0')).toBe('Firefox on macOS');
    expect(describeSessionDevice(null)).toBe('Unknown device');
    expect(describeSessionDevice('curl/8.0')).toBe('curl/8.0');
  });
});

describe('locale text (§19)', () => {
  test('collator is numeric and locale-ordered', () => {
    expect(compareLocaleText('file2', 'file10', 'en')).toBeLessThan(0);
    expect(compareLocaleText('chata', 'hrad', 'cs')).toBeGreaterThan(0);
    expect(compareLocaleText('ábel', 'abel', 'cs')).toBe(0);
  });
  test('layout labels relabel physical keys (QWERTZ)', () => {
    const qwertz = new Map([
      ['KeyY', 'z'],
      ['KeyZ', 'y'],
      ['Digit1', '+'],
    ]);
    expect(layoutKeyLabel('mod+y', qwertz)).toBe('mod+z');
    expect(layoutKeyLabel('mod+k mod+z', qwertz)).toBe('mod+k mod+y');
    expect(layoutKeyLabel('mod+shift+enter', qwertz)).toBe('mod+shift+enter');
    expect(layoutKeyLabel('mod+y', null)).toBe('mod+y');
  });
  test('currency localises and junk is an em dash', () => {
    expect(formatCurrency(1234.5, 'EUR', 'en')).toContain('1,234.50');
    expect(formatCurrency(1234.5, 'CZK', 'cs')).toContain('Kč');
    expect(formatCurrency(Number.NaN, 'EUR', 'en')).toBe('—');
    expect(formatCurrency(1, 'EURO', 'en')).toBe('—');
  });
});

describe('settings history (§15 audit)', () => {
  test('burst collapses to first previous; junk parses empty; cap holds', () => {
    const entry = (next: number, previous: number) => ({
      key: 'general.uiScale',
      layer: 'user' as const,
      at: '2026-12-28T00:00:00Z',
      previous,
      next,
    });
    let entries = appendSettingsHistory([], entry(1.1, 1));
    entries = appendSettingsHistory(entries, entry(1.2, 1.1));
    expect(entries).toHaveLength(1);
    expect(entries[0]?.previous).toBe(1);
    expect(entries[0]?.next).toBe(1.2);
    expect(parseSettingsHistory('not json')).toEqual([]);
    expect(parseSettingsHistory('[{"key":1}]')).toEqual([]);
    expect(parseSettingsHistory(JSON.stringify(entries))).toEqual(entries);
  });
});

describe('profile import report (§15)', () => {
  test('success names layers and replacement; failure explains', () => {
    const ok = buildProfileImportReport({
      files: { 'profile.yaml': '', 'color.yaml': '', 'notes.txt': '' },
      profile: { manifest: { id: 'mine', label: 'Mine' }, layers: { color: {}, layout: null } },
      existingIds: ['mine'],
    });
    expect(ok.ok).toBe(true);
    expect(ok.layers).toEqual(['color']);
    expect(ok.replacedExisting).toBe(true);
    expect(ok.ignoredFiles).toEqual(['notes.txt']);
    const bad = buildProfileImportReport({ files: {}, profile: null, existingIds: [] });
    expect(bad.ok).toBe(false);
    expect(bad.summary).toContain('Nothing to import');
  });
});
