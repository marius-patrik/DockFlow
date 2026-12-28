import { describe, expect, test } from 'bun:test';
import { resolveTooltipCopy } from '@/lib/microcopy/resolve-tooltip-copy';

describe('resolveTooltipCopy', () => {
  test('icon-only control keeps its action, shortcut and consequence', () => {
    expect(
      resolveTooltipCopy({
        action: 'Delete clipboard item',
        shortcut: '⌫',
        consequence: 'Removes it from clipboard history.',
      }),
    ).toEqual({
      action: 'Delete clipboard item',
      shortcut: '⌫',
      consequence: 'Removes it from clipboard history.',
    });
  });

  test('visible label repeat drops the action and keeps the added information', () => {
    expect(
      resolveTooltipCopy({
        action: 'Save',
        visibleLabel: 'Save',
        shortcut: '⌘S',
        consequence: 'Writes the file to disk.',
      }),
    ).toEqual({ shortcut: '⌘S', consequence: 'Writes the file to disk.' });
  });

  test('visible label repeat with nothing added renders no tooltip', () => {
    expect(resolveTooltipCopy({ action: 'More actions', visibleLabel: 'More actions' })).toBeNull();
  });

  test('repeat matching ignores case, spacing and trailing ellipsis', () => {
    expect(
      resolveTooltipCopy({ action: 'Rename…', visibleLabel: '  rename ', shortcut: 'F2' }),
    ).toEqual({ shortcut: 'F2' });
  });

  test('action that adds detail beyond the visible label stays whole', () => {
    expect(resolveTooltipCopy({ action: 'Delete file report.md', visibleLabel: 'Delete' })).toEqual(
      { action: 'Delete file report.md' },
    );
  });

  test('consequence alone still explains a labelled control', () => {
    expect(
      resolveTooltipCopy({
        action: 'Clear browsing data',
        visibleLabel: 'Clear browsing data',
        consequence: 'Cookies, cache and history are removed.',
      }),
    ).toEqual({ consequence: 'Cookies, cache and history are removed.' });
  });
});
