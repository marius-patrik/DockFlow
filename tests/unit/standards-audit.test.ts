import { describe, expect, test } from 'bun:test';
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Patrik standards gate (2026-12-28): neutral OLED default with no purple,
 * no page titles, exactly one shell sidebar, dead settings forbidden, and
 * legacy icon classes bucketed into the three shared icon-size tokens.
 * Adjustable settings/theme vars stay adjustable — this pins only defaults.
 */
const root = path.resolve(import.meta.dir, '../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

describe('standards audit', () => {
  test('default accent is neutral (no purple) and in sync everywhere', () => {
    const yaml = read('settings.yaml').match(
      /key: appearance\.accentColor[\s\S]*?default: "(#[0-9a-f]{6})"/,
    )?.[1];
    const json = read('settings.json').match(
      /"key": "appearance\.accentColor"[\s\S]*?"default": "(#[0-9a-f]{6})"/,
    )?.[1];
    const defaults = read('src/lib/settings-defaults.ts').match(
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
    const css = read('src/index.css');
    // Registry is declaration-split: entry re-exports parts under
    // src/lib/theme-registry/, so audit entry + parts together.
    const registry = [
      read('src/lib/theme-registry.ts'),
      ...globSync('src/lib/theme-registry/*.ts', { cwd: root }).sort().map(read),
    ].join('\n');
    expect(css).toContain('--background: oklch(0 0 0);');
    expect(css).toContain('--sidebar: oklch(0.06 0 0);');
    expect(registry).toContain("'background', 'Background', 'oklch(0 0 0)'");
    expect(css).not.toContain('oklch(0.488 0.243 264.376)');
    expect(css).not.toContain('oklch(0.627 0.265 303.9)');
    expect(css).not.toContain('--mermaid-primary-border: #9370db;');
    expect(registry).not.toContain('#9370db');
  });

  test('no page titles (h1) in app surfaces', () => {
    const offenders: string[] = [];
    for (const file of globSync('src/{components,panels}/**/*.tsx', { cwd: root })) {
      if (file.includes('components/hairline/') || file.includes('components/react-bits/')) {
        continue;
      }
      if (/<h1[\s>]/.test(read(file))) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });

  test('exactly one shell sidebar mounts', () => {
    const mounts = read('src/App.tsx').match(/<AppSidebar[\s/>]/g) ?? [];
    expect(mounts).toHaveLength(1);
  });

  test('dead-settings allowlist stays empty', () => {
    expect(read('settings-dead-keys.yaml')).toContain('entries: []');
  });

  test('legacy icon classes all bucket into the three tokens', () => {
    const css = read('src/index.css');
    // Large bucket is one generic selector past the base step, not an
    // enumeration of every legacy step.
    expect(css).toContain('[class*="size-"]:not([class*="size-("])');
    expect(css).toContain('width: var(--icon-size-lg);');
  });
});
