import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { THEME_VARIABLES as CLIENT_THEME_VARIABLES } from '../../../packages/client/src/lib/theme-registry';
import { THEME_VARIABLES } from '../../../packages/lib/src/theme-registry';
import { renderThemeDefaultsCss } from '../../scripts/generate-theme-css';
import { tsStructure } from '../../scripts/ts-structure';

const root = path.resolve(import.meta.dir, '../../..');

describe('image tool rail width token (#1837, rail icons clipped)', () => {
  test('rail width is an adjustable theme variable in both registries, rendered into the CSS defaults', () => {
    const expected = {
      group: 'Image',
      name: '--image-tool-rail-width',
      label: 'Tool rail width',
      type: 'length' as const,
      dark: '4rem',
      light: '4rem',
      min: 3,
      max: 8,
      step: 0.25,
      unit: 'rem',
    };
    // The client registry drives the ThemeEditor; the lib registry
    // renders the generated CSS defaults. Both carry the token.
    expect(CLIENT_THEME_VARIABLES.find((entry) => entry.name === expected.name)).toEqual(expected);
    expect(THEME_VARIABLES.find((entry) => entry.name === expected.name)).toEqual(expected);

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

  test('default geometry: content box fits the icon button exactly', () => {
    // Default 14px root: rail - p-1 padding - border-e - scrollbar
    // gutters (--scrollbar-width 10px, reserved on both edges so the
    // items stay centred): 56 - 7 - 1 - 20 = 28px, exactly the
    // size-8 icon button. Children fill the content box, so narrower
    // token values shrink the targets instead of clipping them.
    const rootPx = 14;
    const railRem = Number.parseFloat(
      THEME_VARIABLES.find((entry) => entry.name === '--image-tool-rail-width')?.dark ?? '',
    );
    const contentPx = railRem * rootPx - 0.5 * rootPx - 1 - 2 * 10;
    expect(contentPx).toBe(2 * rootPx);
  });

  test('rail derives its width from the token and pickers are compact', () => {
    const structure = tsStructure(
      readFileSync(path.join(root, 'plugins/image/components/ImagePanelCanvasSection.tsx'), 'utf8'),
    );
    expect(structure.jsxUsages.filter((usage) => usage.startsWith('div role="toolbar"'))).toEqual([
      'div role="toolbar" aria-label="Image tools" className="flex w-(--image-tool-rail-width) min-h-0 shrink-0 flex-col items-center gap-1 overflow-x-hidden overflow-y-auto border-e p-1 [scrollbar-gutter:stable_both-edges]"',
    ]);
    // Compact swatch-only pickers filling the rail content box: the
    // full picker carries a hex text input far wider than the rail.
    expect(structure.jsxUsages.filter((usage) => usage.startsWith('ColorPicker'))).toEqual([
      'ColorPicker compact value={color} onChange={setColor} label="Foreground colour" className="w-full shrink-0 [&>button]:w-full"',
      'ColorPicker compact value={bgColor} onChange={setBgColor} label="Background colour" className="w-full shrink-0 [&>button]:w-full"',
    ]);
  });
});
