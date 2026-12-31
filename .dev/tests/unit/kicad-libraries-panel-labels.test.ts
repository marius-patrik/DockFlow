import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { THEME_VARIABLES } from '../../../packages/lib/src/theme-registry';
import { tsStructure } from '../../scripts/ts-structure';

/**
 * KiCad Libraries panel labels (#1844): cards and rows size to their
 * two lines instead of fixed button chrome, clipped labels truncate
 * through TruncatedText (full-text tooltip), and the card/label
 * widths are adjustable theme tokens. Parsed JSX structure and the
 * theme registry are the assertions — exact usage sets, not source
 * snippets or catalogue floors.
 */
const panel = tsStructure(readFileSync('plugins/pcb/components/kicad/LibrariesPanel.tsx', 'utf8'));

describe('KiCad Libraries panel labels (#1844)', () => {
  test('catalogue card sizes to its two lines, never fixed button chrome', () => {
    // The card button is the one whitespace-normal usage: plain,
    // size none, shrinkable inside min-w-0.
    expect(panel.jsxUsages.filter((usage) => usage.includes('whitespace-normal'))).toEqual([
      'Button variant="plain" size="none" type="button" ' +
        'className="min-w-0 flex-1 shrink whitespace-normal text-start" ' +
        'onClick={() => save({ ...state, usage : recordRecent(state.usage, item.libId, Date.now()) })}',
    ]);
    const classTokens = panel.stringLiterals.flatMap((literal) => literal.split(' '));
    expect(classTokens.includes('h-7')).toBe(false);
    expect(classTokens.includes('whitespace-nowrap')).toBe(false);
  });

  test('every clipped label truncates with a full-text tooltip', () => {
    expect(panel.imports.filter((entry) => entry.includes('TruncatedText'))).toEqual([
      '@dockflow/lib/components/TruncatedText:TruncatedText',
    ]);
    // Exact label set: catalogue libId + description, library
    // nickname + URI, PCM name + description.
    expect(panel.jsxUsages.filter((usage) => usage.startsWith('TruncatedText'))).toEqual([
      'TruncatedText text={item.libId} className="block text-sm font-medium"',
      "TruncatedText text={item.description || item.keywords || item.kind item.datasheet ? ' · datasheet' : '' item.model3d ? ' · 3D model' : '' ''} className=\"block text-xs text-muted-foreground\"",
      'TruncatedText text={entry.nickname} className="basis-(--list-label-column-width) font-medium"',
      'TruncatedText text={entry.uri} className="flex-1 text-xs text-muted-foreground"',
      'TruncatedText text={pkg.name pkg.type \'\'} className="block font-medium"',
      "TruncatedText text={pkg.description pkg.licence || 'no licence stated' pkg.versions.map((version) => version.version).join(', ') installed ? installed.version '' : '' ''} className=\"block text-xs text-muted-foreground\"",
    ]);
    // TruncatedText owns the tooltip; no native title attribute
    // anywhere in the panel.
    expect(panel.jsxUsages.filter((usage) => /(^| )title=/.test(usage))).toEqual([]);
  });

  test('card and label-column widths are adjustable theme tokens', () => {
    expect(panel.jsxUsages.filter((usage) => usage.includes('--card-grid-min-width'))).toEqual([
      'div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,var(--card-grid-min-width)),1fr))] gap-1"',
    ]);
    expect(
      panel.jsxUsages.filter((usage) => usage.includes('basis-(--list-label-column-width)')),
    ).toEqual([
      'TruncatedText text={entry.nickname} className="basis-(--list-label-column-width) font-medium"',
    ]);
    const classTokens = panel.stringLiterals.flatMap((literal) => literal.split(' '));
    expect(classTokens.includes('w-44')).toBe(false);
    expect(panel.stringLiterals.some((literal) => literal.includes('240px'))).toBe(false);

    // Registered as length tokens with editor ranges, and the
    // generated CSS defaults carry exactly the registry values.
    const registered = new Map(THEME_VARIABLES.map((variable) => [variable.name, variable]));
    expect(registered.get('--card-grid-min-width')).toMatchObject({
      group: 'Density',
      type: 'length',
      dark: '15rem',
      light: '15rem',
      unit: 'rem',
    });
    expect(registered.get('--list-label-column-width')).toMatchObject({
      group: 'Density',
      type: 'length',
      dark: '11rem',
      light: '11rem',
      unit: 'rem',
    });
    const generatedCss = readFileSync('packages/client/src/theme-defaults.generated.css', 'utf8');
    const generated = new Map(
      [...generatedCss.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map((match) => [
        match[1],
        match[2]?.trim(),
      ]),
    );
    expect(generated.get('--card-grid-min-width')).toBe('15rem');
    expect(generated.get('--list-label-column-width')).toBe('11rem');
  });
});
