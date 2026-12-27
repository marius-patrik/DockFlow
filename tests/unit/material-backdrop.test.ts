import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { THEME_VARIABLES } from '@/lib/theme-registry';

const css = readFileSync(new URL('../../src/index.css', import.meta.url), 'utf8');
const app = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
const shell = readFileSync(
  new URL('../../src/components/ShellLayout.tsx', import.meta.url),
  'utf8',
);
const profile = (path: string) =>
  JSON.parse(readFileSync(new URL(`../../.data/resourcepacks/${path}`, import.meta.url), 'utf8'));

describe('window backdrop + sidebar material (§D/§M)', () => {
  test('vars registered with stock defaults', () => {
    const byName = new Map(THEME_VARIABLES.map((v) => [v.name, v]));
    expect(byName.get('--window-backdrop-tint')?.dark).toBe('transparent');
    expect(byName.get('--window-backdrop-tint-strength')?.dark).toBe('6');
    expect(byName.get('--window-backdrop-image')?.dark).toBe('none');
    expect(byName.get('--window-backdrop-size')?.dark).toBe('cover');
    expect(byName.get('--sidebar-material-background')?.dark).toBe('transparent');
    expect(byName.get('--sidebar-material-blur')?.dark).toBe('0px');
    expect(byName.get('--sidebar-material-saturation')?.dark).toBe('1');
    for (const name of byName.keys()) {
      if (name.includes('backdrop') || name.includes('sidebar-material')) {
        expect(css).toContain(`${name}:`);
      }
    }
  });

  test('backdrop layers tint + wallpaper over shell background', () => {
    expect(app).toContain('data-window-backdrop');
    expect(css).toContain('[data-window-backdrop]');
    expect(css).toContain('var(--window-backdrop-image), var(--shell-background)');
    expect(css).toContain('var(--window-backdrop-size)');
  });

  test('mica tint follows the accent, strength is a var', () => {
    const mica = css.slice(css.indexOf('html[data-material="mica"]'));
    expect(mica).toContain('var(--dockflow-accent) calc(var(--window-backdrop-tint-strength)');
    expect(mica).not.toContain('var(--primary) 6%');
  });

  test('sidebar material consumed by region container only', () => {
    expect(shell).toContain('data-shell-region-container={region}');
    expect(css).toContain('[data-shell-region-container="sidebar"]');
    expect(css).toContain('background: var(--sidebar-material-background)');
    expect(css).toContain('blur(var(--sidebar-material-blur))');
    // Reduce-transparency collapses it like every material surface.
    expect(css).toContain('--sidebar-material-background: var(--shell-background) !important');
  });

  test('profiles express mica/vibrancy as data', () => {
    expect(profile('windows/layouts/windows.json').settings['appearance.material']).toBe('mica');
    expect(profile('macos/layouts/macos.json').settings['appearance.material']).toBe('vibrancy');
    const mac = profile('macos/themes/macos.json').settings['appearance.themeVars'];
    for (const mode of ['dark', 'light']) {
      expect(mac[mode]['--sidebar-material-blur']).toBe('20px');
      expect(mac[mode]['--sidebar-material-background']).toContain('transparent');
    }
  });
});
