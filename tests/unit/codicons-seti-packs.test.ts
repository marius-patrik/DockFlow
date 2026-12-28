import { describe, expect, test } from 'bun:test';
import { codiconName } from '../../src/lib/icon-pack/codicon-name';
import { setiColor, setiSvg } from '../../src/lib/icon-pack/seti-file-icon';
import { resolveProductIconTheme } from '../../src/lib/workbench-options/resolve-product-icon-theme';

/** TODO row 52: bundled Codicons (UI) + Seti (file) icon packs. */
describe('codicons/seti packs', () => {
  test('panel icon names map to codicon glyphs, unknown falls back', () => {
    expect(codiconName('folder-tree')).toBe('files');
    expect(codiconName('git-branch')).toBe('source-control');
    expect(codiconName('settings')).toBe('settings-gear');
    expect(codiconName('nope')).toBe('symbol-misc');
  });

  test('codicons is a selectable product icon pack, junk falls back', () => {
    expect(resolveProductIconTheme('codicons', 'animated')).toBe('codicons');
    expect(resolveProductIconTheme('default', 'codicons')).toBe('codicons');
    expect(resolveProductIconTheme('junk', 'junk')).toBe('animated');
  });

  test('seti colours resolve and glyph inherits currentColor', () => {
    expect(setiColor('blue')).toBe('#519aba');
    expect(setiColor('nope')).toBe('#6d8086');
    expect(setiSvg('<svg viewBox="0 0 32 32"><path d="M0 0"/></svg>')).toContain(
      'fill="currentColor"',
    );
  });
});
