import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseCss } from '../../scripts/css-rules';
import { tsStructure } from '../../scripts/ts-structure';

const root = path.resolve(import.meta.dir, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');
// Registered theme defaults live in the generated sheet (registry →
// theme-defaults.generated.css); index.css holds derivations + rules.
const css =
  read('packages/client/src/index.css') + read('packages/client/src/theme-defaults.generated.css');

/** Every `--shadow-<step>: 0 <y>px <blur>px oklch(0 0 0 / <alpha>%)` in file order. */
function shadowSteps() {
  return [
    ...css.matchAll(/--shadow-(xs|sm|md|lg): 0 (\d+)px (\d+)px oklch\(0 0 0 \/ (\d+)%\)/g),
  ].map((match) => ({
    step: match[1] ?? '',
    blur: Number(match[3]),
    alpha: Number(match[4]),
  }));
}

describe('elevation scale (TODO row 41)', () => {
  test('xs/sm/md/lg steps exist in both colour schemes, rising in blur and alpha', () => {
    const steps = shadowSteps();
    expect(steps.map((entry) => entry.step)).toEqual([
      'xs',
      'sm',
      'md',
      'lg',
      'xs',
      'sm',
      'md',
      'lg',
    ]);
    for (const scheme of [steps.slice(0, 4), steps.slice(4)]) {
      for (let index = 1; index < scheme.length; index += 1) {
        expect(scheme[index]?.blur).toBeGreaterThan(scheme[index - 1]?.blur ?? 0);
        expect(scheme[index]?.alpha).toBeGreaterThan(scheme[index - 1]?.alpha ?? 0);
      }
    }
  });

  test('semantic surface shadows resolve through the scale', () => {
    const sheet = parseCss(css);
    for (const [name, value] of [
      ['--menu-shadow', 'var(--shadow-md)'],
      ['--popover-shadow', 'var(--shadow-md)'],
      ['--dialog-shadow', 'var(--shadow-lg)'],
      ['--toast-shadow', 'var(--shadow-lg)'],
      ['--sheet-shadow', 'var(--shadow-lg)'],
      ['--dock-shadow', 'var(--shadow-lg)'],
      ['--dv-floating-box-shadow', 'var(--shadow-lg)'],
    ] as const) {
      expect(sheet.customProperties.get(name)).toBe(value);
    }
    // parseCss over the full sheet is CPU-heavy under parallel CI load.
  }, 60_000);

  test('floating surfaces consume their semantic elevation token', () => {
    const surfaces: Array<[string, string]> = [
      ['packages/client/src/components/CoachMarks.tsx', 'shadow-(--popover-shadow)'],
      ['packages/client/src/components/ConnectionBanner.tsx', 'shadow-(--dialog-shadow)'],
      ['packages/client/src/components/Omnibar-omnibar-bar.tsx', 'shadow-(--popover-shadow)'],
      ['packages/client/src/components/shell-layout-provider.tsx', 'data-drag-ghost'], // shadow via [data-drag-ghost] --drag-lift-shadow in ux-foundations.css
      ['packages/client/src/components/WindowModeIndicator.tsx', 'shadow-(--toast-shadow)'],
      ['packages/client/src/components/WindowOverview.tsx', 'shadow-(--dialog-shadow)'],
      ['plugins/document/components/document/DocumentShapesBar.tsx', 'shadow-(--popover-shadow)'],
      ['plugins/diagram/components/DiagramVisualEditor.tsx', 'shadow-(--popover-shadow)'],
      ['plugins/terminal/components/TerminalPanel.tsx', 'shadow-(--popover-shadow)'],
    ];
    for (const [file, token] of surfaces) {
      const surface = tsStructure(read(file));
      const classTokens = [...surface.stringLiterals, ...surface.templates].flatMap((text) =>
        text.split(/\s+/),
      );
      const jsxProps = surface.jsxUsages.flatMap((usage) => usage.split(/\s+/));
      expect([...classTokens, ...jsxProps]).toContain(token);
    }
    expect(parseCss(css).hasSelector('[data-slot="preview-card-content"]')).toBe(true);
  }, 60_000);
});
