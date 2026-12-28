import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@/lib/parse-yaml';
import { clampPinnedHoverDelay } from '@/lib/pinned-hover/clamp-pinned-hover-delay';
import { resolvePinnedHoverCard } from '@/lib/pinned-hover/resolve-pinned-hover-card';
import { resolvePinnedHoverMode } from '@/lib/pinned-hover/resolve-pinned-hover-mode';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { THEME_VARIABLES } from '@/lib/theme-registry';
import { THEME_MANAGED_KEYS } from '@/lib/theme-stack';
import { readSourceWithParts } from './read-source-with-parts';

describe('resolvePinnedHoverMode', () => {
  test('modes map to preview/jump-list parts', () => {
    expect(resolvePinnedHoverMode('off')).toEqual({ mode: 'off', preview: false, jumpList: false });
    expect(resolvePinnedHoverMode('preview')).toEqual({
      mode: 'preview',
      preview: true,
      jumpList: false,
    });
    expect(resolvePinnedHoverMode('jump-list')).toEqual({
      mode: 'jump-list',
      preview: false,
      jumpList: true,
    });
    expect(resolvePinnedHoverMode('both')).toEqual({ mode: 'both', preview: true, jumpList: true });
  });
  test('junk resolves to stock off', () => {
    for (const junk of [undefined, null, true, 1, 'thumbnail', '']) {
      expect(resolvePinnedHoverMode(junk).mode).toBe('off');
    }
  });
});

describe('clampPinnedHoverDelay', () => {
  test('clamps and defaults', () => {
    expect(clampPinnedHoverDelay(600)).toBe(600);
    expect(clampPinnedHoverDelay(0)).toBe(0);
    expect(clampPinnedHoverDelay(-50)).toBe(0);
    expect(clampPinnedHoverDelay(99_999)).toBe(3000);
    expect(clampPinnedHoverDelay(450.6)).toBe(451);
    expect(clampPinnedHoverDelay('fast')).toBe(600);
    expect(clampPinnedHoverDelay(Number.NaN)).toBe(600);
  });
});

describe('resolvePinnedHoverCard', () => {
  test('closed pinned app: Open + Unpin, no Close', () => {
    const card = resolvePinnedHoverCard({ open: false, active: false, pinned: true, badge: 0 });
    expect(card.state).toBe('closed');
    expect(card.stateLabel).toBe('Not open');
    expect(card.badgeLabel).toBeNull();
    expect(card.actions.map((a) => a.id)).toEqual(['open', 'unpin']);
    expect(card.actions[0].label).toBe('Open');
  });
  test('open unpinned app: Focus + Close + Pin', () => {
    const card = resolvePinnedHoverCard({ open: true, active: false, pinned: false, badge: 3 });
    expect(card.state).toBe('open');
    expect(card.badgeLabel).toBe('3 unread or changed');
    expect(card.actions.map((a) => a.id)).toEqual(['open', 'close', 'pin']);
    expect(card.actions[0].label).toBe('Focus');
  });
  test('active wins over open; junk badge hidden', () => {
    const card = resolvePinnedHoverCard({
      open: true,
      active: true,
      pinned: true,
      badge: Number.NaN,
    });
    expect(card.state).toBe('active');
    expect(card.stateLabel).toBe('Active');
    expect(card.badgeLabel).toBeNull();
  });
});

describe('settings, profile data, theme vars', () => {
  test('defaults reproduce stock and keys are theme-managed', () => {
    expect(SETTING_DEFAULTS['general.pinnedHoverPreview']).toBe('off');
    expect(SETTING_DEFAULTS['general.pinnedHoverDelay']).toBe(600);
    expect(THEME_MANAGED_KEYS).toContain('general.pinnedHoverPreview');
    expect(THEME_MANAGED_KEYS).toContain('general.pinnedHoverDelay');
    const shellLayout = readSourceWithParts('src/lib/shell-layout.ts');
    expect(shellLayout).toContain("'general.pinnedHoverPreview'");
    expect(shellLayout).toContain("'general.pinnedHoverDelay'");
  });
  test('Windows ships both, macOS ships preview, as data', () => {
    const windows = parseYaml<{ settings: Record<string, unknown> }>(
      readFileSync('.data/resourcepacks/windows/profiles/layout.yaml', 'utf8'),
    );
    expect(windows.settings['general.pinnedHoverPreview']).toBe('both');
    const macos = parseYaml<{ settings: Record<string, unknown> }>(
      readFileSync('.data/resourcepacks/macos/profiles/layout.yaml', 'utf8'),
    );
    expect(macos.settings['general.pinnedHoverPreview']).toBe('preview');
  });
  test('hover vars registered in Dock group with CSS defaults', () => {
    const css = readFileSync('src/theme-defaults.generated.css', 'utf8');
    for (const name of [
      '--pinned-hover-width',
      '--pinned-hover-radius',
      '--pinned-hover-padding',
      '--pinned-hover-gap',
      '--pinned-hover-thumbnail-height',
      '--pinned-hover-thumbnail-background',
      '--pinned-hover-thumbnail-foreground',
    ]) {
      const variable = THEME_VARIABLES.find((v) => v.name === name);
      expect(variable?.group).toBe('Dock');
      expect(css).toContain(`${name}:`);
    }
  });
  test('button consumes vars and has no profile branch', () => {
    const source = readSourceWithParts('src/components/PinnedApps.tsx');
    expect(source).toContain('var(--pinned-hover-width)');
    expect(source).toContain('data-pinned-hover-card');
    expect(source).not.toMatch(/profile\s*===|===\s*['"](windows|macos|vscode)['"]/);
  });
});
