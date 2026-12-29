import { describe, expect, test } from 'bun:test';
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Standards gate (2026-12-28): neutral OLED default with no purple,
 * no page titles, exactly one shell sidebar, dead settings forbidden, and
 * legacy icon classes bucketed into the three shared icon-size tokens.
 * Adjustable settings/theme vars stay adjustable — this pins only defaults.
 */
const root = path.resolve(import.meta.dir, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

describe('standards audit', () => {
  test('default accent is neutral (no purple) and in sync everywhere', () => {
    const yaml = read('settings.yaml').match(
      /key: appearance\.accentColor[\s\S]*?default: "(#[0-9a-f]{6})"/,
    )?.[1];
    const json = read('settings.json').match(
      /"key": "appearance\.accentColor"[\s\S]*?"default": "(#[0-9a-f]{6})"/,
    )?.[1];
    const defaults = read('packages/client/src/lib/settings-defaults.ts').match(
      /'appearance\.accentColor': '(#[0-9a-f]{6})'/,
    )?.[1];
    expect(yaml).toBeDefined();
    expect(json).toBe(yaml);
    expect(defaults).toBe(yaml);
    const [r, g, b] = [1, 3, 5].map((i) => yaml?.slice(i, i + 2));
    expect(r).toBe(g);
    expect(g).toBe(b);
  });

  test('dark default is neutral OLED; no purple chart/mermaid defaults', () => {
    const css = read('packages/client/src/theme-defaults.generated.css');
    const oklch = (name: string) => {
      const m = css.match(new RegExp(`${name}:\\s*oklch\\(([\\d.]+) ([\\d.]+) ([\\d.]+)\\)`));
      expect(m, name).not.toBeNull();
      return { l: Number(m?.[1]), c: Number(m?.[2]), h: Number(m?.[3]) };
    };
    // Property, not exact values: dark surfaces are near-black and
    // neutral (zero chroma); chart hues avoid the purple band.
    for (const name of ['--background', '--sidebar']) {
      const v = oklch(name);
      expect(v.c, name).toBe(0);
      expect(v.l, name).toBeLessThanOrEqual(0.1);
    }
    for (let i = 1; i <= 5; i++) {
      const v = oklch(`--chart-${i}`);
      if (v.c > 0) expect(v.h < 250 || v.h > 330, `--chart-${i} hue`).toBe(true);
    }
    const border = css.match(/--mermaid-primary-border:\s*#([0-9a-f]{6})/i)?.[1] ?? '';
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(border.slice(i, i + 2), 16));
    expect(Math.max(r!, g!, b!) - Math.min(r!, g!, b!)).toBeLessThanOrEqual(16);
  });

  test('no page titles (h1) in app surfaces', () => {
    const offenders: string[] = [];
    for (const file of globSync('packages/client/src/{components,panels}/**/*.tsx', {
      cwd: root,
    })) {
      if (file.includes('components/hairline/') || file.includes('components/react-bits/')) {
        continue;
      }
      if (/<h1[\s>]/.test(read(file))) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });

  test('exactly one shell sidebar mounts', () => {
    const mounts = read('packages/client/src/App.tsx').match(/<AppSidebar[\s/>]/g) ?? [];
    expect(mounts).toHaveLength(1);
  });

  test('dead-settings allowlist stays empty', () => {
    expect(read('settings-dead-keys.yaml')).toMatch(/entries:\s*\[\]/);
  });

  test('legacy icon classes all bucket into the three tokens', () => {
    const css = read('packages/client/src/index.css');
    // Large bucket is one generic selector past the base step, not an
    // enumeration of every legacy step.
    expect(css).toMatch(/\[class\*="size-"\][^{]*\{[^}]*width:\s*var\(--icon-size-lg\)/);
  });
});
