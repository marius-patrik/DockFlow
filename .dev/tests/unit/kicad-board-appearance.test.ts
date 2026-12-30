import { describe, expect, test } from 'bun:test';
import { addStackupCopperLayer } from '../../../packages/client/src/lib/kicad/add-stackup-copper-layer';
import { applyBoardTheme } from '../../../packages/client/src/lib/kicad/apply-board-theme';
import { applyLayerPreset } from '../../../packages/client/src/lib/kicad/apply-layer-preset';
import { emptyBoard } from '../../../packages/client/src/lib/kicad/board';
import { BOARD_THEMES } from '../../../packages/client/src/lib/kicad/board-appearance';
import { builtinLayerPresets } from '../../../packages/client/src/lib/kicad/builtin-layer-presets';
import { defaultBoardDesignSetup } from '../../../packages/client/src/lib/kicad/default-board-design-setup';
import { exportBoardTheme } from '../../../packages/client/src/lib/kicad/export-board-theme';
import { magneticSnap } from '../../../packages/client/src/lib/kicad/magnetic-snap';
import { normalizeAppearance } from '../../../packages/client/src/lib/kicad/normalize-appearance';
import { normalizeGrid } from '../../../packages/client/src/lib/kicad/normalize-grid';
import { parseBoardTheme } from '../../../packages/client/src/lib/kicad/parse-board-theme';
import { removeStackupEntry } from '../../../packages/client/src/lib/kicad/remove-stackup-entry';
import { resolveLayerDisplay } from '../../../packages/client/src/lib/kicad/resolve-layer-display';
import { saveLayerPreset } from '../../../packages/client/src/lib/kicad/save-layer-preset';
import { updateStackupEntry } from '../../../packages/client/src/lib/kicad/update-stackup-entry';

describe('kicad board appearance (slice 33)', () => {
  test('themes catalogue + export/import round-trip, junk refused', () => {
    const boardThemesIds = BOARD_THEMES.map((entry) => entry.id);
    expect(new Set(boardThemesIds).size).toBe(boardThemesIds.length);
    expect([...boardThemesIds].sort()).toEqual([
      'colourblind-safe',
      'dark',
      'high-contrast',
      'kicad-default',
      'light',
    ]);
    const setup = applyBoardTheme(defaultBoardDesignSetup(), BOARD_THEMES[1] as never);
    const theme = parseBoardTheme(exportBoardTheme(setup, 'Mine'));
    expect(theme.name).toBe('Mine');
    expect(theme.colours['F.Cu']).toBe('#e05555');
    expect(() => parseBoardTheme('nope')).toThrow();
    expect(() => parseBoardTheme('{"colours":{"F.Cu":"red"}}')).toThrow();
  });

  test('normalize clamps junk appearance/grid', () => {
    const appearance = normalizeAppearance({
      themeId: 'bogus',
      customColours: { 'F.Cu': '#AABBCC', 'B.Cu': 'blue' },
      opacity: { 'F.Cu': 2, 'B.Cu': -1 },
      favourites: ['F.Cu', 'F.Cu'],
    } as never);
    expect(appearance.themeId).toBe('kicad-default');
    expect(appearance.customColours).toEqual({ 'F.Cu': '#aabbcc' });
    expect(appearance.opacity).toEqual({ 'F.Cu': 1, 'B.Cu': 0 });
    expect(appearance.favourites).toEqual(['F.Cu']);
    expect(normalizeGrid({ presetId: '10mil' }).xMm).toBeCloseTo(0.254);
    expect(normalizeGrid({ xMm: -1 }).presetId).toBe('custom');
  });

  test('display: solo, disabled, hidden, high-contrast, opacity', () => {
    const base = defaultBoardDesignSetup();
    const solo = { ...base, appearance: { ...normalizeAppearance(undefined), soloLayer: 'B.Cu' } };
    expect(resolveLayerDisplay(solo, 'F.Cu').visible).toBe(false);
    expect(resolveLayerDisplay(solo, 'B.Cu').visible).toBe(true);
    const disabled = { ...base, disabledTechnicalLayers: ['F.SilkS'] };
    expect(resolveLayerDisplay(disabled, 'F.SilkS').visible).toBe(false);
    expect(resolveLayerDisplay(base, 'F.Cu', { hidden: ['F.Cu'] }).visible).toBe(false);
    const contrast = {
      ...base,
      appearance: {
        ...normalizeAppearance(undefined),
        highContrast: true,
        opacity: { 'B.Cu': 0.8 },
      },
    };
    const dimmed = resolveLayerDisplay(contrast, 'B.Cu', { activeLayer: 'F.Cu' });
    expect(dimmed.opacity).toBe(0.25);
    expect(dimmed.colour).toBe('#6b7280');
    expect(resolveLayerDisplay(contrast, 'F.Cu', { activeLayer: 'F.Cu' }).opacity).toBe(1);
  });

  test('layer presets builtin + user save/apply', () => {
    const setup = defaultBoardDesignSetup();
    const copper = builtinLayerPresets(setup).find((preset) => preset.name === 'Copper only');
    const hidden = applyLayerPreset(setup, copper as never);
    expect(hidden).toContain('F.SilkS');
    expect(hidden.filter((l) => l === 'F.Cu')).toEqual([]);
    const saved = saveLayerPreset(setup, 'Mine', ['B.Cu']);
    expect(saved.layerPresets?.[0]?.visible).toContain('F.Cu');
    expect(saved.layerPresets?.[0]?.visible.filter((l) => l === 'B.Cu')).toEqual([]);
  });

  test('magnetic snap priority + grid fallback + toggles', () => {
    const board = emptyBoard();
    board.tracks.push({
      uuid: 't1',
      start: [10, 10],
      end: [20, 10],
      width: 0.25,
      layer: 'F.Cu',
      netId: 1,
    } as never);
    board.graphics.push({
      uuid: 'g1',
      kind: 'line',
      start: [10.1, 10],
      end: [30, 10],
      width: 0.1,
      layer: 'Edge.Cuts',
    } as never);
    const setup = defaultBoardDesignSetup();
    const snap = magneticSnap(board, setup, [10.05, 10], 1);
    expect(snap.kind).toBe('track-end');
    expect(snap.point).toEqual([10, 10]);
    const noTracks = {
      ...setup,
      grid: {
        ...normalizeGrid(undefined),
        magnetic: { pads: true, trackEnds: false, graphics: true, origin: true },
      },
    };
    expect(magneticSnap(board, noTracks, [10.05, 10], 1).kind).toBe('graphic');
    const far = magneticSnap(board, setup, [50.13, 50.13], 0.5);
    expect(far.kind).toBe('grid');
    expect(far.point).toEqual([50.25, 50.25]);
  });

  test('stackup ops keep copper count honest', () => {
    const setup = defaultBoardDesignSetup();
    const edited = updateStackupEntry(setup, 2, {
      thicknessMm: 1.2,
      material: 'Rogers',
      epsilonR: 3.4,
    });
    expect(edited.stackup.entries[2]?.thicknessMm).toBe(1.2);
    expect(updateStackupEntry(setup, 2, { thicknessMm: -1 }).stackup.entries[2]?.thicknessMm).toBe(
      setup.stackup.entries[2]?.thicknessMm,
    );
    const grown = addStackupCopperLayer(setup);
    expect(grown.copperLayers).toBe(3);
    expect(grown.stackup.entries.filter((entry) => entry.kind === 'copper')).toHaveLength(3);
    expect(() => removeStackupEntry(setup, 1)).toThrow(/copper/i);
    expect(removeStackupEntry(setup, 0).stackup.entries).toHaveLength(
      setup.stackup.entries.length - 1,
    );
  });
});
