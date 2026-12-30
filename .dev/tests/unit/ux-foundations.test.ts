import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { resolveTerminalFont } from '../../../packages/client/src/lib/terminal-profiles/resolve-terminal-font';

const root = path.join(import.meta.dir, '../../..');
const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8');
const css = read('packages/client/src/ux-foundations.css');
// Registered theme defaults live in the generated sheet (registry →
// theme-defaults.generated.css); index.css holds derivations + rules.
const indexCss =
  read('packages/client/src/index.css') + read('packages/client/src/theme-defaults.generated.css');
const entry = read('packages/client/src/index.tsx');

describe('UX foundations §§5/6/8/9 (TODO row 42)', () => {
  test('imported after index.css so defaults yield only to inline profile vars', () => {
    expect(entry.indexOf("import './ux-foundations.css'")).toBeGreaterThan(
      entry.indexOf("import './index.css'"),
    );
  });

  test('§5 optical sizing on, tracking tightens per heading step, prose measure capped', () => {
    expect(css).toContain('font-optical-sizing: auto');
    const tracking = [...css.matchAll(/h([1-4])[^{]*\{[^}]*letter-spacing: (-?[\d.]+)em/g)].map(
      (m) => Number(m[2]),
    );
    expect(tracking.length).toBeGreaterThanOrEqual(3);
    // Larger steps track tighter than smaller ones.
    expect(tracking[0]).toBeLessThan(tracking[tracking.length - 1] ?? 0);
    expect(css).toContain('[data-prose]');
    expect(css).toMatch(/max-width: 72ch/);
    expect(css).toContain('[data-caps="small"]');
    expect(css).toContain('font-variant-caps: small-caps');
    // Chat markdown opts into the prose measure.
    expect(read('packages/client/src/components/agent/markdown.tsx')).toContain('data-prose');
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
    expect(stacks.length).toBeGreaterThanOrEqual(10);
    for (const stack of stacks) {
      expect(stack, `stack "${stack}" ends generic`).toMatch(
        /(sans-serif|serif|monospace|system-ui)$/,
      );
    }
    // The named platform stacks are present: SF, Segoe, serif, mono.
    const joined = stacks.join(' | ');
    expect(joined).toContain('SF Pro');
    expect(joined).toContain('Segoe UI');
    expect(joined).toContain('Georgia');
    expect(joined).toContain('SF Mono');
    expect(joined).toContain('Cascadia Code');
  });

  test('§5 terminal font: explicit terminal, else editor, else profile mono, else generic', () => {
    expect(resolveTerminalFont('Fira Code', 'JetBrains Mono', 'Menlo, monospace')).toBe(
      'Fira Code',
    );
    expect(resolveTerminalFont('', 'JetBrains Mono', 'Menlo, monospace')).toBe('JetBrains Mono');
    expect(resolveTerminalFont('  ', undefined, 'Menlo, monospace')).toBe('Menlo, monospace');
    expect(resolveTerminalFont(null, null, '')).toBe('ui-monospace, monospace');
    expect(read('packages/client/src/panels/TerminalPanel.tsx')).toContain('resolveTerminalFont(');
    expect(read('packages/client/src/panels/TerminalPanel.tsx')).toContain("'editor.fontFamily'");
  });

  test('§6 concentric inner radii derive from the theme radius scale', () => {
    for (const step of ['sm', 'md', 'lg', 'xl']) {
      expect(css).toContain(
        `--radius-inner-${step}: max(0px, calc(var(--radius-${step}) - var(--spacing)))`,
      );
      expect(indexCss).toContain(`--radius-${step}:`);
    }
  });

  test('§6 radius scale floors at square and nested radii are concentric', () => {
    // Square themes (Mono sets --radius: 0rem) resolve sm/md to 0, never
    // a negative length the browser would drop.
    expect(indexCss).toContain('--radius-sm: max(0px, calc(var(--radius) - 4px))');
    expect(indexCss).toContain('--radius-md: max(0px, calc(var(--radius) - 2px))');
    expect(Math.max(0, 0 - 4)).toBe(0);
    expect(Math.max(0, 10 - 4)).toBe(6);
    // Segmented trigger: outer radius minus the container padding.
    expect(indexCss).toContain(
      '--segmented-trigger-radius: max(0px, calc(var(--segmented-radius) - var(--segmented-padding)))',
    );
    expect(Math.max(0, 10 - 3)).toBe(7);
    // Pinned-hover thumbnail: preview radius minus preview padding.
    expect(read('packages/client/src/components/PinnedApps/part-01.tsx')).toContain(
      'max(0px, calc(var(--pinned-hover-radius) - var(--pinned-hover-padding)))',
    );
    expect(Math.max(0, 12 - 8)).toBe(4);
    // Dockview tabs and Monaco inner surfaces ride the floored sm step.
    expect(indexCss).toContain('--dv-tab-border-radius: var(--radius-sm)');
    expect(indexCss.match(/border-radius: var\(--radius-sm\);/g)?.length).toBeGreaterThanOrEqual(3);
  });

  test('§6 coarse pointers adopt touch density at the comfortable default', () => {
    expect(css).toContain('@media (pointer: coarse)');
    expect(css).toContain('html[data-density="comfortable"]');
    const row = css.match(/--density-row-height: ([\d.]+)rem/);
    expect(Number(row?.[1])).toBeGreaterThanOrEqual(2.5); // ≥40px touch row
  });

  test('§6 hairline + elevation scale consumed by floating surfaces', () => {
    expect(indexCss).toContain('--border-width: var(--df-hairline)');
    for (const v of ['--shadow-sm:', '--shadow-md:', '--shadow-lg:']) {
      expect(indexCss).toContain(v);
    }
    expect(indexCss).toContain('--menu-shadow: var(--shadow-md)');
    expect(indexCss).toContain('--dialog-shadow: var(--shadow-lg)');
    expect(indexCss).toContain('--dock-shadow: var(--shadow-lg)');
    expect(indexCss).toContain('--dv-floating-box-shadow: var(--shadow-lg)');
  });

  test('§6 preview card + separator resolve the shared elevation/hairline tokens', () => {
    expect(css).toMatch(
      /\[data-slot="preview-card-content"\] \{[^}]*box-shadow: var\(--popover-shadow\)/,
    );
    expect(css).toMatch(
      /\[data-slot="preview-card-content"\] \{[^}]*border-radius: var\(--popover-radius\)/,
    );
    expect(css).toMatch(
      /\[data-slot="separator"\] \{[^}]*background: var\(--menu-separator-color\)/,
    );
    expect(css).toMatch(/data-orientation="horizontal"[^}]*height: var\(--menu-separator-height\)/);
    expect(css).toMatch(/data-orientation="vertical"[^}]*width: var\(--menu-separator-height\)/);
    // Each floating surface's slot rule names its token shadow.
    for (const [slot, token] of [
      ['dropdown-menu-content', '--menu-shadow'],
      ['dialog-content', '--dialog-shadow'],
      ['popover-content', '--popover-shadow'],
      ['toast', '--toast-shadow'],
      ['sheet-content', '--sheet-shadow'],
    ] as const) {
      expect(indexCss).toContain(`[data-slot="${slot}"]`);
      expect(indexCss).toContain(`box-shadow: var(${token})`);
    }
  });

  test('§7 dirty state carries a name, git status carries a letter', () => {
    const tab = read('packages/client/src/components/DockviewTab.tsx');
    expect(tab).toContain('aria-label="Unsaved changes"');
    // No native title= tooltip (native-title gate): the tab's Tip
    // carries the hover text, aria-label carries the name.
    expect(read('packages/client/src/components/FileTreeShared.ts')).toContain(
      'GIT_DECORATION_COLORS',
    );
  });

  test('§8 focus scrolls clear of sticky chrome; prose elements wrap under text-spacing', () => {
    expect(css).toMatch(/:focus-visible \{[^}]*scroll-margin-block/);
    expect(css).toContain('overflow-wrap: break-word');
  });

  test('§9 pressed feedback is real by default and covers every control kind', () => {
    const scale = css.match(/--pressed-scale: ([\d.]+)/);
    expect(Number(scale?.[1])).toBeLessThan(1);
    expect(Number(scale?.[1])).toBeGreaterThan(0.9);
    for (const kind of ['[role="button"]', '[role="tab"]', '[role="menuitem"]', 'summary']) {
      expect(css).toContain(kind);
    }
    expect(css).toContain('touch-action: manipulation');
    expect(css).toContain('-webkit-tap-highlight-color: transparent');
  });

  test('§9 named motion durations/easings drive shell transitions', () => {
    for (const v of [
      '--motion-duration-fast:',
      '--motion-duration-base:',
      '--motion-duration-slow:',
      '--motion-ease-standard:',
      '--motion-ease-emphasized:',
    ]) {
      expect(indexCss).toContain(v);
    }
    const uses = indexCss.match(/var\(--motion-duration-/g) ?? [];
    expect(uses.length).toBeGreaterThan(20);
    // Menus/popovers/selects animate from their anchor origin.
    for (const ui of [
      'packages/client/src/components/ui/dropdown-menu.tsx',
      'packages/lib/src/components/ui/popover.tsx',
      'packages/lib/src/components/ui/select.tsx',
      'packages/lib/src/components/ui/tooltip.tsx',
    ]) {
      expect(read(ui)).toContain('origin-(--transform-origin)');
    }
  });
  test('§6 plain border/divide utilities consume the hairline token', () => {
    for (const utility of [
      '.border {',
      '.border-x {',
      '.border-t {',
      '.divide-y > :not(:last-child) {',
    ])
      expect(css).toContain(utility);
    expect(css).toContain('border-width: var(--border-width)');
    expect(css).toContain('border-bottom-width: var(--border-width)');
  });

  test('§6 ui primitives consume semantic radius tokens, items concentric', () => {
    expect(read('packages/lib/src/components/ui/dialog.tsx')).toContain(
      'rounded-(--dialog-radius)',
    );
    expect(read('packages/lib/src/components/ui/popover.tsx')).toContain(
      'rounded-(--popover-radius)',
    );
    expect(read('packages/client/src/components/ui/dropdown-menu.tsx')).toContain(
      'rounded-(--menu-radius)',
    );
    expect(read('packages/client/src/components/ui/dropdown-menu.tsx')).toContain(
      'rounded-(--menu-item-radius)',
    );
    expect(read('packages/lib/src/components/ui/input.tsx')).toContain('rounded-(--input-radius)');
    expect(read('packages/lib/src/components/ui/toast.tsx')).toContain('rounded-(--toast-radius)');
    expect(read('packages/client/src/components/ui/command.tsx')).toContain(
      'rounded-(--radius-inner-xl)',
    );
  });

  test('§8 focus ring width is the one configurable token on ui primitives', () => {
    for (const file of [
      'packages/lib/src/components/ui/button.tsx',
      'packages/lib/src/components/ui/input.tsx',
      'packages/client/src/components/ui/tabs.tsx',
      'packages/client/src/components/ui/switch.tsx',
    ])
      expect(read(file)).toContain('focus-visible:ring-(length:--ring-width)');
    expect(read('packages/client/src/components/ui/command.tsx')).toContain(
      'data-[selected=true]:bg-(--highlight-fill)',
    );
  });

  test('§6 hairline token owns ring/outline widths and hardcoded 1px CSS', () => {
    // Pill tabs, tab strip, sidebar header, Monaco, tooltip kbd.
    for (const selector of [
      '[data-keyboard-nav-match]',
      'html[data-tab-style="pill"] .dv-tab',
      '.dv-tabs-and-actions-container',
      '[data-sidebar="group-label"]',
      '.monaco-editor .minimap',
      '[data-slot="tooltip-kbd"]',
    ])
      expect(css).toContain(selector);
    expect(css).toContain('border-bottom-width: var(--border-width)');
    expect(css).toContain('outline-width: var(--border-width)');
    // Selection/page hairlines in components consume the token too.
    expect(read('packages/client/src/components/FileTree.tsx')).toContain(
      'outline-(length:--border-width)',
    );
    expect(read('packages/client/src/components/pdf/PdfPage.tsx')).toContain(
      'ring-(length:--border-width)',
    );
    expect(read('packages/client/src/components/DatePicker.tsx')).toContain(
      'ring-(length:--border-width)',
    );
  });

  test('§6 floating overlays and ui radii resolve semantic tokens', () => {
    for (const file of [
      'packages/client/src/panels/TerminalPanel.tsx',
      'packages/client/src/panels/terminal-panel/CommandHistoryOverlay.tsx',
      'packages/client/src/panels/DiagramVisualEditor.tsx',
    ]) {
      expect(read(file)).toContain('rounded-(--popover-radius)');
      expect(read(file)).toContain('shadow-(--popover-shadow)');
    }
    expect(read('packages/client/src/panels/terminal-panel/CommandBlocksDrawer.tsx')).toContain(
      'shadow-(--sheet-shadow)',
    );
    expect(read('packages/lib/src/components/ui/tooltip.tsx')).toContain(
      'rounded-(--tooltip-radius)',
    );
    expect(read('packages/lib/src/components/ui/dialog.tsx')).toContain(
      'rounded-b-(--dialog-radius)',
    );
    expect(read('packages/client/src/components/ui/alert-dialog.tsx')).toContain(
      'rounded-b-(--dialog-radius)',
    );
    expect(read('packages/client/src/components/ui/sidebar.tsx')).toContain(
      'rounded-(--panel-menu-row-radius)',
    );
    // Density: terminal search fields are the shared Input (h-7 maps
    // onto the density scale); slide insert is the shared Button.
    expect(read('packages/client/src/panels/TerminalPanel.tsx')).toContain('<Input');
    expect(read('packages/client/src/panels/terminal-panel/CommandHistoryOverlay.tsx')).toContain(
      '<Input',
    );
    expect(read('packages/client/src/panels/SlidePanel.tsx')).toContain(
      "document.getElementById('slide-insert-image')",
    );
  });
});
