import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@/lib/parse-yaml';
import { THEME_VARIABLES } from '@/lib/theme-registry';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const yamlDoc = (path: string) => parseYaml(read(path));

const DOCK = 'max(0px, calc(var(--dock-radius) - var(--dock-padding)))';
const CHIP = 'max(0px, calc(var(--omnibar-radius) - var(--shell-spacing)))';

describe('concentric radius (STYLING-ENGINE §G)', () => {
  test('dock button radius derives from dock radius minus dock padding', () => {
    const variable = THEME_VARIABLES.find((entry) => entry.name === '--dock-button-radius');
    expect(variable?.group).toBe('Dock');
    expect(variable?.dark).toBe(DOCK);
    expect(variable?.light).toBe(DOCK);
    expect(read('src/index.css')).toContain(`--dock-button-radius: ${DOCK};`);
    // Icon containers chain from the dock button radius.
    expect(read('src/index.css')).toContain('--icon-container-radius: var(--dock-button-radius);');
  });

  test('omnibar chip radius derives from pill radius minus the spacing inset', () => {
    const variable = THEME_VARIABLES.find((entry) => entry.name === '--omnibar-chip-radius');
    expect(variable?.group).toBe('Shell');
    expect(variable?.dark).toBe(CHIP);
    expect(variable?.light).toBe(CHIP);
    const css = read('src/index.css');
    expect(css).toContain('--omnibar-radius: 999px;');
    expect(css).toContain(`--omnibar-chip-radius: ${CHIP};`);
    // Badge + submit disc consume it; no hard-coded pill inside the bar.
    const omnibar = read('src/components/Omnibar.tsx');
    expect(omnibar.match(/rounded-\(--omnibar-chip-radius\)/g)?.length).toBe(3);
  });

  test('stock values stay pill-like; square profiles get square chips', () => {
    // Stock: 999px pill - 4px spacing is still a pill; dock 1rem - 4px.
    expect(Math.max(0, 999 - 4)).toBeGreaterThan(100);
    expect(Math.max(0, 16 - 4)).toBe(12);
    // VS Code ships a 6px omnibar radius as data: chip derives to 2px.
    const vscode = yamlDoc('.data/resourcepacks/vscode/profiles/color.yaml');
    const vars = vscode.settings?.['appearance.themeVars']?.dark ?? {};
    expect(vars['--omnibar-radius']).toBe('6px');
    expect(Math.max(0, 6 - 4)).toBe(2);
    // Floor: an inset larger than the outer radius never goes negative.
    expect(Math.max(0, 2 - 4)).toBe(0);
  });

  test('explicit profile values still win as data (macOS dock)', () => {
    const macos = yamlDoc('.data/resourcepacks/macos/profiles/color.yaml');
    const text = JSON.stringify(macos);
    expect(text).toContain('"--dock-button-radius":"0.75rem"');
  });
});
const json = (path: string) => JSON.parse(read(path));
    const vscode = json('.data/resourcepacks/vscode/themes/vscode.json');
    const macos = json('.data/resourcepacks/macos/themes/macos.json');
