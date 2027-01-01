import { describe, expect, test } from 'bun:test';
import { resolveSurfaceColorVars } from '../../../packages/lib/src/resolve-surface-color-vars';
import { SETTING_DEFAULTS } from '../../../packages/lib/src/settings-defaults';
import { THEME_VARIABLES } from '../../../packages/lib/src/theme-registry';

const byName = new Map(THEME_VARIABLES.map((variable) => [variable.name, variable]));

describe('terminal/Monaco colours default to the app theme (#1901)', () => {
  test('surface variables are var() chains into the shell palette', () => {
    expect(byName.get('--terminal-background')?.dark).toBe('var(--background)');
    expect(byName.get('--terminal-background')?.light).toBe('var(--background)');
    expect(byName.get('--terminal-foreground')?.dark).toBe('var(--foreground)');
    expect(byName.get('--terminal-cursor')?.dark).toBe('var(--highlight-color)');
    expect(byName.get('--terminal-selection')?.dark).toBe('var(--selection)');
    expect(byName.get('--editor-background')?.dark).toBe('var(--background)');
    expect(byName.get('--editor-foreground')?.dark).toBe('var(--foreground)');
  });

  test('colour settings default empty (app theme) and are persisted keys', () => {
    for (const key of [
      'editor.backgroundColor',
      'editor.foregroundColor',
      'terminal.backgroundColor',
      'terminal.foregroundColor',
    ]) {
      expect(SETTING_DEFAULTS[key]).toBe('');
    }
    // Font family settings likewise default to the theme.
    expect(SETTING_DEFAULTS['editor.fontFamily']).toBe('');
    expect(SETTING_DEFAULTS['terminal.fontFamily']).toBe('');
  });

  test('empty settings stamp nothing; pins stamp only their surface', () => {
    expect(resolveSurfaceColorVars({}, {})).toEqual({
      '--editor-background': null,
      '--editor-foreground': null,
      '--terminal-background': null,
      '--terminal-foreground': null,
    });
    const pinned = resolveSurfaceColorVars({ 'terminal.backgroundColor': ' #101418 ' }, {});
    expect(pinned['--terminal-background']).toBe('#101418');
    expect(pinned['--editor-background']).toBeNull();
  });

  test('clearing a pin restores the theme override instead of a stale value', () => {
    const vars = resolveSurfaceColorVars(
      { 'editor.foregroundColor': '' },
      { '--editor-foreground': '#abcdef' },
    );
    expect(vars['--editor-foreground']).toBe('#abcdef');
  });
});
