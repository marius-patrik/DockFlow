import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@/lib/parse-yaml';
import { BUNDLED_WALLPAPERS } from '@/lib/wallpaper/bundled-wallpapers';
import {
  MAX_WALLPAPER_DATA_URL_CHARS,
  resolveWallpaperVars,
} from '@/lib/wallpaper/resolve-wallpaper-vars';

const SHA = 'a'.repeat(64);

describe('resolveWallpaperVars', () => {
  test('none resolves to the stock shell backdrop', () => {
    const { active, vars } = resolveWallpaperVars({ 'appearance.wallpaper': 'none' });
    expect(active).toBe(false);
    expect(vars['--window-backdrop-image']).toBe('none');
    expect(vars['--window-backdrop-opacity']).toBe('1');
    expect(vars['--window-backdrop-blur']).toBe('0px');
    expect(vars['--window-backdrop-scrim']).toBe('transparent');
  });

  test('every bundled id resolves to its gradient with default controls', () => {
    for (const wallpaper of BUNDLED_WALLPAPERS) {
      const { active, vars } = resolveWallpaperVars({ 'appearance.wallpaper': wallpaper.id });
      expect(active).toBe(true);
      expect(vars['--window-backdrop-image']).toBe(wallpaper.image);
      expect(vars['--window-backdrop-size']).toBe('cover');
      expect(vars['--window-backdrop-position']).toBe('center');
      expect(vars['--window-backdrop-repeat']).toBe('no-repeat');
      expect(vars['--window-backdrop-opacity']).toBe('1');
      expect(vars['--window-backdrop-scrim']).toContain('35%');
    }
  });

  test('custom upload reference, URL, data URL and gradient all resolve', () => {
    const upload = resolveWallpaperVars({
      'appearance.wallpaper': 'custom',
      'appearance.wallpaperCustom': `/api/wallpaper/${SHA}`,
    });
    expect(upload.vars['--window-backdrop-image']).toBe(`url("/api/wallpaper/${SHA}")`);

    const remote = resolveWallpaperVars({
      'appearance.wallpaper': 'custom',
      'appearance.wallpaperCustom': 'https://example.com/wall.jpg',
    });
    expect(remote.vars['--window-backdrop-image']).toBe('url("https://example.com/wall.jpg")');

    const data = resolveWallpaperVars({
      'appearance.wallpaper': 'custom',
      'appearance.wallpaperCustom': 'data:image/png;base64,iVBORw0KGgo=',
    });
    expect(data.vars['--window-backdrop-image']).toBe('url("data:image/png;base64,iVBORw0KGgo=")');

    const gradient = resolveWallpaperVars({
      'appearance.wallpaper': 'custom',
      'appearance.wallpaperCustom': 'linear-gradient(180deg, #87ceeb, #3a7d44)',
    });
    expect(gradient.vars['--window-backdrop-image']).toBe(
      'linear-gradient(180deg, #87ceeb, #3a7d44)',
    );
  });

  test('fit, position, opacity, blur and scrim map to theme vars', () => {
    const { vars } = resolveWallpaperVars({
      'appearance.wallpaper': 'aurora',
      'appearance.wallpaperFit': 'tile',
      'appearance.wallpaperPosition': 'top-left',
      'appearance.wallpaperOpacity': 60,
      'appearance.wallpaperBlur': 12,
      'appearance.wallpaperScrim': 50,
    });
    expect(vars['--window-backdrop-size']).toBe('auto');
    expect(vars['--window-backdrop-repeat']).toBe('repeat');
    expect(vars['--window-backdrop-position']).toBe('top left');
    expect(vars['--window-backdrop-opacity']).toBe('0.6');
    expect(vars['--window-backdrop-blur']).toBe('12px');
    expect(vars['--window-backdrop-scrim']).toContain('50%');

    const fill = resolveWallpaperVars({
      'appearance.wallpaper': 'aurora',
      'appearance.wallpaperFit': 'fill',
      'appearance.wallpaperOpacity': 250,
      'appearance.wallpaperBlur': -4,
    });
    expect(fill.vars['--window-backdrop-size']).toBe('100% 100%');
    expect(fill.vars['--window-backdrop-opacity']).toBe('1');
    expect(fill.vars['--window-backdrop-blur']).toBe('0px');
  });

  test('unsafe or oversize custom values resolve to no image', () => {
    for (const bad of [
      'javascript:alert(1)',
      'url("https://example.com/x.jpg"); background: red',
      'linear-gradient(red, blue); } body { display: none',
      'linear-gradient(url(https://example.com/x.jpg), blue)',
      `/api/wallpaper/${'z'.repeat(64)}`,
      `data:image/png;base64,${'A'.repeat(MAX_WALLPAPER_DATA_URL_CHARS)}`,
      '',
      42,
      null,
    ]) {
      const { active, vars } = resolveWallpaperVars({
        'appearance.wallpaper': 'custom',
        'appearance.wallpaperCustom': bad,
      });
      expect(active).toBe(false);
      expect(vars['--window-backdrop-image']).toBe('none');
    }
  });

  test('unknown choice and junk controls fall back to defaults', () => {
    const unknown = resolveWallpaperVars({ 'appearance.wallpaper': 'nope' });
    expect(unknown.active).toBe(false);
    const junk = resolveWallpaperVars({
      'appearance.wallpaper': 'dunes',
      'appearance.wallpaperFit': 'stretchy',
      'appearance.wallpaperPosition': 'middle-ish',
      'appearance.wallpaperOpacity': 'loud',
    });
    expect(junk.vars['--window-backdrop-size']).toBe('cover');
    expect(junk.vars['--window-backdrop-position']).toBe('center');
    expect(junk.vars['--window-backdrop-opacity']).toBe('1');
  });
});

describe('welcome/empty-area wallpaper choices', () => {
  test('solid colour resolves to a flat gradient; junk colour is inactive', () => {
    const solid = resolveWallpaperVars({
      'appearance.wallpaper': 'color',
      'appearance.wallpaperColor': '#1e3a5f',
    });
    expect(solid.active).toBe(true);
    expect(solid.vars['--window-backdrop-image']).toBe('linear-gradient(#1e3a5f, #1e3a5f)');
    const oklch = resolveWallpaperVars({
      'appearance.wallpaper': 'color',
      'appearance.wallpaperColor': 'oklch(0.4 0.1 250)',
    });
    expect(oklch.active).toBe(true);
    for (const bad of ['red; background: blue', 'url(https://example.com/x.jpg)', '', 42]) {
      expect(
        resolveWallpaperVars({ 'appearance.wallpaper': 'color', 'appearance.wallpaperColor': bad })
          .active,
      ).toBe(false);
    }
  });

  test('Windows and macOS bundled wallpapers exist and profiles select them', () => {
    const ids = BUNDLED_WALLPAPERS.map((wallpaper) => wallpaper.id);
    expect(ids).toContain('windows-bloom');
    expect(ids).toContain('macos-horizon');
    const windows = parseYaml<{ settings: Record<string, unknown> }>(
      readFileSync('.data/resourcepacks/windows/profiles/layout.yaml', 'utf8'),
    );
    const macos = parseYaml<{ settings: Record<string, unknown> }>(
      readFileSync('.data/resourcepacks/macos/profiles/layout.yaml', 'utf8'),
    );
    expect(windows.settings['appearance.wallpaper']).toBe('windows-bloom');
    expect(macos.settings['appearance.wallpaper']).toBe('macos-horizon');
  });
});
