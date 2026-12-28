import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '@/lib/parse-yaml';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { THEME_VARIABLES } from '@/lib/theme-registry';
import { THEME_MANAGED_KEYS } from '@/lib/theme-stack';
import { minimizeKeyframes } from '@/lib/window-minimize/minimize-keyframes';
import { parseMotionDurationMs } from '@/lib/window-minimize/parse-motion-duration-ms';
import { resolveWindowMinimizeEffect } from '@/lib/window-minimize/resolve-window-minimize-effect';

const root = path.join(import.meta.dir, '..', '..');
const read = (relative: string) => readFileSync(path.join(root, relative), 'utf8');

const source = { x: 200, y: 100, width: 800, height: 600 };
const target = { x: 560, y: 900, width: 48, height: 48 };

function transformOf(keyframe: Keyframe): string {
  return String(keyframe.transform);
}

describe('window minimize effect (§H/§N)', () => {
  test('effect resolves with stock scale fallback', () => {
    expect(resolveWindowMinimizeEffect('genie')).toBe('genie');
    expect(resolveWindowMinimizeEffect('none')).toBe('none');
    expect(resolveWindowMinimizeEffect('scale')).toBe('scale');
    expect(resolveWindowMinimizeEffect('spin')).toBe('scale');
    expect(resolveWindowMinimizeEffect(undefined)).toBe('scale');
  });

  test('duration parses ms and s, junk falls back', () => {
    expect(parseMotionDurationMs('320ms', 100)).toBe(320);
    expect(parseMotionDurationMs('0.32s', 100)).toBe(320);
    expect(parseMotionDurationMs('0ms', 100)).toBe(0);
    expect(parseMotionDurationMs('fast', 100)).toBe(100);
    expect(parseMotionDurationMs('-5ms', 100)).toBe(100);
  });

  test('scale lands centred on the pinned icon and fades out', () => {
    const frames = minimizeKeyframes({
      effect: 'scale',
      direction: 'minimize',
      source,
      target,
      finalScale: 0.08,
      genieSkewDeg: 12,
    });
    expect(frames).toHaveLength(3);
    expect(transformOf(frames[0])).toContain('translate(0.00px, 0.00px) scale(1.0000, 1.0000)');
    // Target centre (584, 924) minus source centre (600, 400).
    expect(transformOf(frames[2])).toContain('translate(-16.00px, 524.00px)');
    expect(transformOf(frames[2])).toContain('scale(0.0600, 0.0600)');
    expect(frames[2].opacity).toBe(0);
  });

  test('in-place fallback shrinks to the final scale without moving', () => {
    const frames = minimizeKeyframes({
      effect: 'scale',
      direction: 'minimize',
      source,
      target: null,
      finalScale: 0.08,
      genieSkewDeg: 12,
    });
    expect(transformOf(frames[2])).toContain('translate(0.00px, 0.00px) scale(0.0800, 0.0800)');
  });

  test('genie squeezes horizontally first and skews toward the target', () => {
    const rightTarget = { x: 1200, y: 900, width: 48, height: 48 };
    const frames = minimizeKeyframes({
      effect: 'genie',
      direction: 'minimize',
      source,
      target: rightTarget,
      finalScale: 0.08,
      genieSkewDeg: 12,
    });
    const mid = transformOf(frames[1]);
    const scaleMatch = mid.match(/scale\(([\d.]+), ([\d.]+)\) skewX\((-?[\d.]+)deg\)/);
    expect(scaleMatch).not.toBeNull();
    const [, scaleX, scaleY, skew] = scaleMatch as RegExpMatchArray;
    expect(Number(scaleX)).toBeLessThan(Number(scaleY));
    expect(Number(skew)).toBeLessThan(0);
    const leftFrames = minimizeKeyframes({
      effect: 'genie',
      direction: 'minimize',
      source,
      target: { x: 0, y: 900, width: 48, height: 48 },
      finalScale: 0.08,
      genieSkewDeg: 12,
    });
    expect(transformOf(leftFrames[1])).toMatch(/skewX\((?!-)[\d.]+deg\)/);
  });

  test('restore is the exact reverse of minimize', () => {
    const options = {
      effect: 'genie' as const,
      source,
      target,
      finalScale: 0.08,
      genieSkewDeg: 12,
    };
    const minimize = minimizeKeyframes({ ...options, direction: 'minimize' });
    const restore = minimizeKeyframes({ ...options, direction: 'restore' });
    expect(restore.map(transformOf)).toEqual(minimize.map(transformOf).reverse());
    expect(restore.map((frame) => frame.offset)).toEqual([0, 0.55, 1]);
    expect(restore[2].opacity).toBe(1);
  });

  test('degenerate rects and junk scales stay finite', () => {
    const frames = minimizeKeyframes({
      effect: 'genie',
      direction: 'minimize',
      source: { x: 0, y: 0, width: 0, height: 0 },
      target: { x: 10, y: 10, width: 0, height: 0 },
      finalScale: Number.NaN,
      genieSkewDeg: 999,
    });
    for (const frame of frames) {
      expect(transformOf(frame)).not.toContain('NaN');
      expect(transformOf(frame)).not.toContain('Infinity');
    }
  });

  test('settings schema, defaults and theme-managed keys agree', () => {
    const schema = parseYaml(read('settings.yaml')) as {
      sections: { fields: { key: string; default: unknown; options?: { value: string }[] }[] }[];
    };
    const fields = schema.sections.flatMap((section) => section.fields);
    const effect = fields.find((field) => field.key === 'appearance.windowMinimizeEffect');
    expect(effect?.default).toBe('scale');
    expect(effect?.options?.map((option) => option.value)).toEqual(['scale', 'genie', 'none']);
    const intoIcon = fields.find((field) => field.key === 'general.pinnedDockMinimizeIntoIcon');
    expect(intoIcon?.default).toBe(true);
    expect(SETTING_DEFAULTS['appearance.windowMinimizeEffect']).toBe('scale');
    expect(SETTING_DEFAULTS['general.pinnedDockMinimizeIntoIcon']).toBe(true);
    expect(THEME_MANAGED_KEYS).toContain('appearance.windowMinimizeEffect');
    expect(THEME_MANAGED_KEYS).toContain('general.pinnedDockMinimizeIntoIcon');
  });

  test('profile data: macOS genie, Windows scale, VS Code none', () => {
    const macos = parseYaml(read('profiles/macos/layout.yaml'));
    const windows = parseYaml(read('profiles/windows/layout.yaml'));
    const vscode = parseYaml(read('profiles/vscode/layout.yaml'));
    expect(macos.settings['appearance.windowMinimizeEffect']).toBe('genie');
    expect(macos.settings['general.pinnedDockMinimizeIntoIcon']).toBe(true);
    expect(windows.settings['appearance.windowMinimizeEffect']).toBe('scale');
    expect(vscode.settings['appearance.windowMinimizeEffect']).toBe('none');
  });

  test('theme vars registered with CSS defaults', () => {
    const css = read('src/index.css');
    for (const [name, value] of [
      ['--motion-duration-minimize', '320ms'],
      ['--window-minimize-scale', '0.08'],
      ['--window-minimize-genie-skew', '12deg'],
    ] as const) {
      const variable = THEME_VARIABLES.find((entry) => entry.name === name);
      expect(variable?.group).toBe('Motion');
      expect(variable?.dark).toBe(value);
      expect(css).toContain(`${name}: ${value};`);
    }
  });

  test('layout wiring plays the effect both ways, no profile branches', () => {
    const layout = read('src/lib/layout.ts');
    expect(layout).toContain("direction: 'minimize'");
    expect(layout).toContain("direction: 'restore'");
    expect(layout).toContain('resolveWindowMinimizeEffect');
    expect(layout).toContain('prefers-reduced-motion');
    for (const file of [
      'src/lib/layout.ts',
      'src/lib/window-minimize/animate-window-minimize.ts',
      'src/lib/window-minimize/minimize-keyframes.ts',
    ]) {
      expect(read(file)).not.toMatch(/profile\s*===|===\s*'(macos|windows|vscode)'/);
    }
  });
});
    const schema = JSON.parse(read('settings.json')) as {
    const macos = JSON.parse(read('.data/resourcepacks/macos/layouts/macos.json'));
    const windows = JSON.parse(read('.data/resourcepacks/windows/layouts/windows.json'));
    const vscode = JSON.parse(read('.data/resourcepacks/vscode/layouts/vscode.json'));
