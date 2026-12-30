import { describe, expect, test } from 'bun:test';
import { codiconName } from '../../../packages/client/src/lib/icon-pack/codicon-name';
import { setiColor } from '../../../packages/client/src/lib/icon-pack/seti-color';
import { setiSvg } from '../../../packages/client/src/lib/icon-pack/seti-svg';
import { SETTINGS_SCHEMA } from '../../../packages/client/src/lib/settings-schema';

/** TODO row 52: bundled Codicons (UI) + Seti (file) icon packs. */
describe('codicons/seti packs', () => {
  test('panel icon names map to codicon glyphs, unknown falls back', () => {
    expect(codiconName('folder-tree')).toBe('files');
    expect(codiconName('git-branch')).toBe('source-control');
    expect(codiconName('settings')).toBe('settings-gear');
    expect(codiconName('nope')).toBe('symbol-misc');
  });

  test('codicons is a selectable UI icon pack', () => {
    const field = SETTINGS_SCHEMA.sections
      .flatMap((section) => section.fields)
      .find((entry) => entry.key === 'appearance.uiIconPack');
    expect(field?.options?.map((option) => option.value)).toContain('codicons');
  });

  test('seti colours resolve and glyph inherits currentColor', () => {
    expect(setiColor('blue')).toBe('#519aba');
    expect(setiColor('nope')).toBe('#6d8086');
    expect(setiSvg('<svg viewBox="0 0 32 32"><path d="M0 0"/></svg>')).toContain(
      'fill="currentColor"',
    );
  });
});
