import { describe, expect, test } from 'bun:test';
import { PANEL_IDS } from '../../../packages/client/src/lib/layout/panel-ids';

/**
 * 2026-12-28: the layout editor is an actual tab, opening as a
 * floating window by default when layout edit mode is entered — not a
 * fixed portal overlay rendered by the shell. The panel registry
 * contract is the exact shipped panel ID set, layout editor included.
 */
describe('layout editor tab', () => {
  test('registered as a real panel in the exact shipped panel set', () => {
    expect([...PANEL_IDS]).toEqual([
      'files',
      'git',
      'github',
      'flow',
      'data',
      'agent',
      'browser',
      'keychain',
      'document',
      'image',
      'slide',
      'sheet',
      'illustrator',
      'terminal',
      'problems',
      'remote',
      'blender',
      'kicad',
      'cad',
      'music',
      'video',
      'settings',
      'layout',
      'appearance',
    ]);
    expect(new Set(PANEL_IDS).size).toBe(PANEL_IDS.length);
  });
});
