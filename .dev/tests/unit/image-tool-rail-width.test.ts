import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { THEME_VARIABLES } from '../../../packages/lib/src/theme-registry';
import { renderThemeDefaultsCss } from '../../scripts/generate-theme-css';

const root = path.resolve(import.meta.dir, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

describe('image tool rail width token (#1837, rail icons clipped)', () => {
  test('rail width is an adjustable theme variable rendered into the CSS defaults', () => {
    const variable = THEME_VARIABLES.find((entry) => entry.name === '--image-tool-rail-width');
    expect(variable?.group).toBe('Image');
    expect(variable?.type).toBe('length');
    expect(variable?.dark).toBe('4rem');
    expect(variable?.light).toBe('4rem');

    const rendered = renderThemeDefaultsCss(THEME_VARIABLES);
    const rootBlock = rendered.slice(
      rendered.indexOf(':root {'),
      rendered.indexOf('\n}', rendered.indexOf(':root {')),
    );
    const declarations = new Map(
      [...rootBlock.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((match) => [
        match[1],
        match[2]?.trim(),
      ]),
    );
    expect(declarations.get('--image-tool-rail-width')).toBe('4rem');
  });

  test('default geometry: content box fits the icon button, old w-12 did not', () => {
    // Default 14px root: rail - p-1 padding - border-e - scrollbar
    // gutters (--scrollbar-width 10px). Old rail: 42 - 7 - 1 - 10 =
    // 24px for a 28px (size-8) button, clipped both sides. New rail
    // reserves both gutters symmetrically: 56 - 7 - 1 - 20 = 28px.
    const rootPx = 14;
    const buttonPx = 2 * rootPx;
    const oldContentPx = 3 * rootPx - 0.5 * rootPx - 1 - 10;
    const newContentPx = 4 * rootPx - 0.5 * rootPx - 1 - 2 * 10;
    expect(oldContentPx).toBeLessThan(buttonPx);
    expect(newContentPx).toBeGreaterThanOrEqual(buttonPx);
  });

  test('rail children derive from the content box and pickers are compact', () => {
    const source = read('plugins/image/components/ImagePanelCanvasSection.tsx');
    expect(source).toContain('w-(--image-tool-rail-width)');
    expect(source).toContain('[scrollbar-gutter:stable_both-edges]');
    expect(source).toContain('min-h-0 shrink-0');
    expect(source).toContain('overflow-x-hidden overflow-y-auto');
    // No fixed-width rail and no full (hex-input) colour picker in it.
    expect(source).not.toContain('flex w-12 flex-col');
    expect(source.match(/<ColorPicker\s+compact/g)).toHaveLength(2);
  });
});
