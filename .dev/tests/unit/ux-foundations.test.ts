import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { resolveTerminalFont } from '@dockflow/plugin-terminal/functions/resolve-terminal-font';
import { parseCss } from '../../scripts/css-rules';

const root = path.join(import.meta.dir, '../../..');
const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8');
const sheet = parseCss(read('packages/client/src/ux-foundations.css'));
// Registered theme defaults live in the generated sheet (registry →
// theme-defaults.generated.css); index.css holds derivations + rules.
const indexSheet = parseCss(
  read('packages/client/src/index.css') + read('packages/client/src/theme-defaults.generated.css'),
);
const entry = read('packages/client/src/index.tsx');

describe('UX foundations §§5/6/8/9 (TODO row 42)', () => {
  test('imported after index.css so defaults yield only to inline profile vars', () => {
    // Parsed import statements in order (tsStructure imports are sorted).
    const importLines = entry
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('import '));
    expect(importLines.indexOf("import './index.css';")).toBeGreaterThanOrEqual(0);
    expect(importLines.indexOf("import './ux-foundations.css';")).toBeGreaterThan(
      importLines.indexOf("import './index.css';"),
    );
  });

  test('§5 optical sizing on, tracking tightens per heading step, prose measure capped', () => {
    expect(sheet.declaration('html', 'font-optical-sizing')).toBe('auto');
    const tracking = [1, 2, 3, 4].map((level) =>
      Number.parseFloat(sheet.declaration(`h${level}`, 'letter-spacing') ?? 'NaN'),
    );
    expect(tracking).toEqual([-0.02, -0.015, -0.01, 0]);
    expect(sheet.declaration('[data-prose]', 'max-width')).toBe('72ch');
    expect(sheet.declaration('[data-caps="small"]', 'font-variant-caps')).toBe('small-caps');
  });

  test('§5 every profile font stack ends in a metric-compatible generic family', () => {
    const packs = readdirSync(path.join(root, '.data/resourcepacks'));
    const stacks: string[] = [];
    for (const pack of packs) {
      const dir = path.join(root, '.data/resourcepacks', pack, 'profiles');
      let files: string[] = [];
      try {
        files = readdirSync(dir).filter((f) => f.endsWith('.yaml'));
      } catch {
        continue;
      }
      for (const file of files) {
        const text = readFileSync(path.join(dir, file), 'utf8');
        // Stacks may wrap across lines; a trailing comma continues.
        const lines = text.split('\n');
        for (let i = 0; i < lines.length; i++) {
          const m = lines[i]?.match(/--font-(?:sans|mono|serif):\s*(.+)$/);
          if (!m) continue;
          let value = (m[1] ?? '').trim();
          while (value.endsWith(',') && i + 1 < lines.length) {
            value += ` ${(lines[++i] ?? '').trim()}`;
          }
          stacks.push(value.replace(/^["']|["']$/g, '').trim());
        }
      }
    }
    // Exact shipped stack set: a new profile stack is a deliberate
    // addition here, and every stack ends in a generic family.
    expect([...new Set(stacks)].sort()).toEqual([
      '"Segoe WPC", "Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif',
      '"Zed Mono", "IBM Plex Mono", ui-monospace, monospace',
      '"Zed Sans", "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      "'Cascadia Code', Consolas, monospace",
      "'Lucida Console', 'Courier New', monospace",
      "'SF Mono', Menlo, monospace",
      "'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif",
      "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif",
      'Consolas, "Courier New", monospace',
      "Georgia, 'Times New Roman', serif",
      "Tahoma, 'Segoe UI', Geneva, Verdana, sans-serif",
      "ui-monospace, 'SF Mono', Menlo, Consolas, monospace",
      "ui-sans-system, -apple-system, system-ui, 'Segoe UI', Helvetica, Arial, sans-serif",
    ]);
    for (const stack of stacks) {
      expect(stack, `stack "${stack}" ends generic`).toMatch(
        /(sans-serif|serif|monospace|system-ui)$/,
      );
    }
  });

  test('§5 terminal font: explicit terminal, else editor, else profile mono, else generic', () => {
    expect(resolveTerminalFont('Fira Code', 'JetBrains Mono', 'Menlo, monospace')).toBe(
      'Fira Code',
    );
    expect(resolveTerminalFont('', 'JetBrains Mono', 'Menlo, monospace')).toBe('JetBrains Mono');
    expect(resolveTerminalFont('  ', undefined, 'Menlo, monospace')).toBe('Menlo, monospace');
    expect(resolveTerminalFont(null, null, '')).toBe('ui-monospace, monospace');
  });

  test('§6 concentric inner radii derive from the theme radius scale', () => {
    for (const step of ['sm', 'md', 'lg', 'xl']) {
      expect(sheet.customProperties.get(`--radius-inner-${step}`)).toBe(
        `max(0px, calc(var(--radius-${step}) - var(--spacing)))`,
      );
      expect(indexSheet.customProperties.has(`--radius-${step}`)).toBe(true);
    }
  });

  test('§6 radius scale floors at square and nested radii are concentric', () => {
    // Square themes (Mono sets --radius: 0rem) resolve sm/md to 0, never
    // a negative length the browser would drop.
    expect(indexSheet.customProperties.get('--radius-sm')).toBe(
      'max(0px, calc(var(--radius) - 4px))',
    );
    expect(indexSheet.customProperties.get('--radius-md')).toBe(
      'max(0px, calc(var(--radius) - 2px))',
    );
    // Segmented trigger: outer radius minus the container padding.
    expect(indexSheet.customProperties.get('--segmented-trigger-radius')).toBe(
      'max(0px, calc(var(--segmented-radius) - var(--segmented-padding)))',
    );
    // Dockview tabs and Monaco inner surfaces ride the floored sm step;
    // the fourth is the bare-`rounded` rebind onto the same step (#1835).
    expect(indexSheet.customProperties.get('--dv-tab-border-radius')).toBe('var(--radius-sm)');
    expect(
      indexSheet.values('border-radius').filter((value) => value === 'var(--radius-sm)'),
    ).toEqual(['var(--radius-sm)', 'var(--radius-sm)', 'var(--radius-sm)', 'var(--radius-sm)']);
  });

  test('§6 coarse pointers adopt touch density at the comfortable default', () => {
    const coarse = sheet.rules.filter((rule) => rule.context.includes('@media (pointer: coarse)'));
    const comfortable = coarse.find((rule) =>
      rule.selectors.some((selector) => selector.includes('html[data-density="comfortable"]')),
    );
    expect(comfortable?.declarations['--density-row-height']).toBe('2.5rem'); // 40px touch row
  });

  test('§6 hairline + elevation scale consumed by floating surfaces', () => {
    expect(indexSheet.customProperties.get('--border-width')).toBe('var(--df-hairline)');
    for (const token of ['--shadow-sm', '--shadow-md', '--shadow-lg']) {
      expect(indexSheet.customProperties.has(token)).toBe(true);
    }
    expect(indexSheet.customProperties.get('--menu-shadow')).toBe('var(--shadow-md)');
    expect(indexSheet.customProperties.get('--dialog-shadow')).toBe('var(--shadow-lg)');
    expect(indexSheet.customProperties.get('--dock-shadow')).toBe('var(--shadow-lg)');
    expect(indexSheet.customProperties.get('--dv-floating-box-shadow')).toBe('var(--shadow-lg)');
  });

  test('§6 preview card + separator resolve the shared elevation/hairline tokens', () => {
    expect(sheet.declaration('[data-slot="preview-card-content"]', 'box-shadow')).toBe(
      'var(--popover-shadow)',
    );
    expect(sheet.declaration('[data-slot="preview-card-content"]', 'border-radius')).toBe(
      'var(--popover-radius)',
    );
    expect(sheet.declaration('[data-slot="separator"]', 'background')).toBe(
      'var(--menu-separator-color)',
    );
    expect(sheet.declarationWhere('data-orientation="horizontal"', 'height')).toBe(
      'var(--menu-separator-height)',
    );
    expect(sheet.declarationWhere('data-orientation="vertical"', 'width')).toBe(
      'var(--menu-separator-height)',
    );
    // Each floating surface's slot rule names its token shadow.
    for (const [slot, token] of [
      ['dropdown-menu-content', '--menu-shadow'],
      ['dialog-content', '--dialog-shadow'],
      ['popover-content', '--popover-shadow'],
      ['toast', '--toast-shadow'],
      ['sheet-content', '--sheet-shadow'],
    ] as const) {
      expect(indexSheet.declaration(`[data-slot="${slot}"]`, 'box-shadow')).toBe(`var(${token})`);
    }
  });

  test('§8 focus scrolls clear of sticky chrome; prose elements wrap under text-spacing', () => {
    expect(sheet.declaration(':focus-visible', 'scroll-margin-block')).toBe('3rem');
    expect(sheet.values('overflow-wrap')).toEqual(['break-word']);
  });

  test('§9 pressed feedback is real by default and covers every control kind', () => {
    const scale = Number(sheet.customPropertyValues('--pressed-scale')[0]);
    expect(scale).toBeLessThan(1);
    expect(scale).toBeGreaterThan(0.9);
    const pressed = sheet.rules.find((rule) =>
      rule.selectors.some((selector) => selector.includes(':active')),
    );
    for (const kind of ['[role="button"]', '[role="tab"]', '[role="menuitem"]', 'summary']) {
      expect(pressed?.selector).toContain(kind);
    }
    expect(sheet.values('touch-action')).toEqual(['manipulation']);
    expect(sheet.values('-webkit-tap-highlight-color')).toEqual(['transparent']);
  });

  test('§9 named motion durations/easings drive shell transitions', () => {
    expect(indexSheet.customProperties.get('--motion-duration-fast')).toBe('120ms');
    expect(indexSheet.customProperties.get('--motion-duration-base')).toBe('180ms');
    expect(indexSheet.customProperties.get('--motion-duration-slow')).toBe('260ms');
    expect(indexSheet.customProperties.get('--motion-ease-standard')).toBe(
      'cubic-bezier(0.4, 0, 0.2, 1)',
    );
    expect(indexSheet.customProperties.get('--motion-ease-emphasized')).toBe(
      'cubic-bezier(0.2, 0, 0, 1)',
    );
    const uses = indexSheet.rules.flatMap((rule) =>
      Object.values(rule.declarations).filter((value) => value.includes('var(--motion-duration-')),
    );
    expect(uses.length).toBe(23);
  });

  test('§6 plain border/divide utilities consume the hairline token', () => {
    expect(sheet.declaration('.border', 'border-width')).toBe('var(--border-width)');
    expect(sheet.declarationWhere('.border-x', 'border-inline-width')).toBe('var(--border-width)');
    expect(sheet.declarationWhere('.border-t', 'border-top-width')).toBe('var(--border-width)');
    expect(sheet.declaration('.divide-y > :not(:last-child)', 'border-bottom-width')).toBe(
      'var(--border-width)',
    );
  });

  test('§6 hairline token owns ring/outline widths and hardcoded 1px CSS', () => {
    // Pill tabs, tab strip, sidebar header, Monaco, tooltip kbd: each
    // surface has a rule, and every border/outline width the sheet
    // declares resolves through the one hairline token.
    for (const selector of [
      '[data-keyboard-nav-match]',
      'html[data-tab-style="pill"] .dv-tab',
      '.dv-tabs-and-actions-container',
      '[data-sidebar="group-label"]',
      '.monaco-editor .minimap',
      '[data-slot="tooltip-kbd"]',
    ]) {
      expect(sheet.hasSelector(selector), selector).toBe(true);
    }
    expect(new Set(sheet.values('border-bottom-width'))).toEqual(new Set(['var(--border-width)']));
    expect(new Set(sheet.values('outline-width'))).toEqual(new Set(['var(--border-width)']));
  });
});
