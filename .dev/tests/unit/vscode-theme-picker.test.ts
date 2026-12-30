import { describe, expect, test } from 'bun:test';
import {
  bundledThemePickerEntries,
  cancelThemePicker,
  commitThemePicker,
  filterThemePickerEntries,
  highlightTheme,
  moveThemeHighlight,
  openThemePicker,
  themePickerOutcome,
} from '../../../packages/client/src/lib/vscode-theme-picker';

describe('VS Code theme picker live preview (parity §17)', () => {
  test('bundled entries: six colour themes, Seti/Minimal/None file icons, Default product', () => {
    expect(bundledThemePickerEntries('color').map((entry) => entry.label)).toEqual([
      'Dark Modern',
      'Dark+',
      'Light Modern',
      'Light+',
      'Dark High Contrast',
      'Light High Contrast',
    ]);
    expect(bundledThemePickerEntries('fileIcon').map((entry) => entry.id)).toEqual([
      'vs-seti',
      'vs-minimal',
      'none',
    ]);
    expect(bundledThemePickerEntries('productIcon')).toEqual([{ id: 'default', label: 'Default' }]);
  });

  test('highlight previews live without committing; commit applies highlighted', () => {
    const opened = openThemePicker(
      'color',
      bundledThemePickerEntries('color'),
      'Default Dark Modern',
    );
    expect(opened.issues).toEqual([]);
    expect(themePickerOutcome(opened)).toEqual({
      action: 'preview',
      themeId: 'Default Dark Modern',
    });
    const previewing = highlightTheme(opened, 'Default Light Modern');
    expect(themePickerOutcome(previewing)).toEqual({
      action: 'preview',
      themeId: 'Default Light Modern',
    });
    expect(previewing.committedId).toBeNull();
    const committed = commitThemePicker(previewing);
    expect(committed.closed).toBe(true);
    expect(themePickerOutcome(committed)).toEqual({
      action: 'apply',
      themeId: 'Default Light Modern',
    });
  });

  test('cancel reverts preview to the theme in effect on open', () => {
    const opened = openThemePicker('fileIcon', bundledThemePickerEntries('fileIcon'), 'vs-seti');
    const cancelled = cancelThemePicker(highlightTheme(opened, 'none'));
    expect(cancelled.highlightedId).toBe('vs-seti');
    expect(themePickerOutcome(cancelled)).toEqual({ action: 'revert', themeId: 'vs-seti' });
  });

  test('arrow movement wraps at both ends', () => {
    const opened = openThemePicker(
      'color',
      bundledThemePickerEntries('color'),
      'Default Dark Modern',
    );
    expect(moveThemeHighlight(opened, -1).highlightedId).toBe('Default High Contrast Light');
    expect(moveThemeHighlight(opened, 1).highlightedId).toBe('Default Dark+');
    expect(moveThemeHighlight(opened, 6).highlightedId).toBe('Default Dark Modern');
    expect(moveThemeHighlight(opened, -7).highlightedId).toBe('Default High Contrast Light');
  });

  test('type-ahead filter matches label and id, order preserved', () => {
    const entries = bundledThemePickerEntries('color');
    expect(filterThemePickerEntries(entries, 'light').map((entry) => entry.label)).toEqual([
      'Light Modern',
      'Light+',
      'Light High Contrast',
    ]);
    expect(filterThemePickerEntries(entries, '  ')).toEqual(entries);
    expect(filterThemePickerEntries(entries, 'no-such-theme')).toEqual([]);
  });

  test('named refusals leave the session unchanged', () => {
    const opened = openThemePicker('color', bundledThemePickerEntries('color'), 'Default Dark+');
    const unknown = highlightTheme(opened, 'Solarized Dark');
    expect(unknown.highlightedId).toBe('Default Dark+');
    expect(unknown.issues.map((issue) => issue.code)).toEqual(['unknown-highlight']);
    const closed = commitThemePicker(opened);
    const afterClose = highlightTheme(closed, 'Default Light+');
    expect(afterClose.highlightedId).toBe('Default Dark+');
    expect(afterClose.issues.map((issue) => issue.code)).toEqual(['session-closed']);
    expect(commitThemePicker(closed).issues.map((issue) => issue.code)).toEqual(['session-closed']);
  });

  test('open names duplicate, empty and unknown-current entries', () => {
    const dup = openThemePicker(
      'color',
      [
        { id: 'a', label: 'A' },
        { id: 'a', label: 'A again' },
      ],
      'a',
    );
    expect(dup.entries).toEqual([{ id: 'a', label: 'A' }]);
    expect(dup.issues.map((issue) => issue.code)).toEqual(['duplicate-id']);
    const empty = openThemePicker('color', [], 'a');
    expect(empty.closed).toBe(true);
    expect(empty.issues.map((issue) => issue.code)).toEqual(['empty-entries']);
    const unknownCurrent = openThemePicker('color', bundledThemePickerEntries('color'), 'Monokai');
    expect(unknownCurrent.originalId).toBe('Monokai');
    expect(unknownCurrent.highlightedId).toBe('Default Dark Modern');
    expect(unknownCurrent.issues.map((issue) => issue.code)).toEqual(['unknown-current']);
    expect(themePickerOutcome(cancelThemePicker(unknownCurrent))).toEqual({
      action: 'revert',
      themeId: 'Monokai',
    });
  });
});
