import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@/lib/parse-yaml';
import {
  COMMAND_PALETTE_PLACEMENTS,
  resolveCommandPalettePlacement,
} from '../../../packages/client/src/lib/palette/resolve-command-palette-placement';
import { resolveOmnibarBackdrop } from '../../../packages/client/src/lib/palette/resolve-omnibar-backdrop';

describe('resolveCommandPalettePlacement', () => {
  test('every placement passes through', () => {
    for (const placement of COMMAND_PALETTE_PLACEMENTS) {
      expect(resolveCommandPalettePlacement(placement)).toBe(placement);
    }
  });

  test('junk and unset resolve to the stock top-centre anchor', () => {
    expect(resolveCommandPalettePlacement(undefined)).toBe('top-center');
    expect(resolveCommandPalettePlacement('bottom')).toBe('top-center');
    expect(resolveCommandPalettePlacement(42)).toBe('top-center');
  });

  test('Windows profile data places the palette bottom-left with no backdrop blur', () => {
    const layout = parseYaml<{ settings: Record<string, unknown> }>(
      readFileSync('.data/resourcepacks/windows/profiles/layout.yaml', 'utf8'),
    );
    expect(layout.settings['general.commandPalettePlacement']).toBe('bottom-left');
    expect(layout.settings['general.omnibarBackdropStyle']).toBe('none');
    expect(
      resolveOmnibarBackdrop({ style: 'none', blur: 12, color: '#000000', opacity: 45 }).filter,
    ).toBe('none');
  });
});
