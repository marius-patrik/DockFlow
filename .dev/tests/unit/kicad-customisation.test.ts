import { describe, expect, test } from 'bun:test';
import type { PlaceableItem } from '../../../packages/client/src/lib/kicad/customisation';
import {
  assignLayerColours,
  COLOURBLIND_PALETTE,
  contextCommandIdsFor,
  contrastRatio,
  cycleSelection,
  findKeymapConflicts,
  formatMeasurement,
  markerAnnouncement,
  mirrorItem,
  netAnnouncement,
  normalizePcbPreferences,
  nudgeItem,
  PCB_COMMANDS,
  PCB_THEMES,
  parseMeasurement,
  resolveKeymap,
  rotateItem,
  searchPcbHelp,
  searchPcbOmnibar,
  selectionAnnouncement,
  snapValue,
  themeById,
  themeContrastReport,
  validateBinding,
} from '../../../packages/client/src/lib/kicad/customisation';

describe('kicad customisation (slice 19)', () => {
  test('command catalogue covers every editor with unique ids', () => {
    const ids = PCB_COMMANDS.map((command) => command.id);
    expect(new Set(ids).size).toBe(ids.length);
    const pcbCommandsIds = PCB_COMMANDS.map((entry) => entry.id);
    expect(new Set(pcbCommandsIds).size).toBe(pcbCommandsIds.length);
    expect([...pcbCommandsIds].sort()).toEqual([
      'kicad.3d.resetView',
      'kicad.annotate',
      'kicad.archive',
      'kicad.editor.3d',
      'kicad.editor.calculators',
      'kicad.editor.footprint',
      'kicad.editor.libraries',
      'kicad.editor.outputs',
      'kicad.editor.pcb',
      'kicad.editor.preferences',
      'kicad.editor.schematic',
      'kicad.editor.scripting',
      'kicad.editor.simulation',
      'kicad.editor.symbol',
      'kicad.editor.transfer',
      'kicad.footprint.addPad',
      'kicad.footprint.check',
      'kicad.help',
      'kicad.pcb.delete',
      'kicad.pcb.drc',
      'kicad.pcb.export',
      'kicad.pcb.fabrication',
      'kicad.pcb.fillZones',
      'kicad.pcb.flip',
      'kicad.pcb.import',
      'kicad.pcb.outline',
      'kicad.pcb.rotate',
      'kicad.pcb.route',
      'kicad.pcb.select',
      'kicad.pcb.via',
      'kicad.pcb.zone',
      'kicad.schematic.addSymbol',
      'kicad.schematic.bom',
      'kicad.schematic.copy',
      'kicad.schematic.cut',
      'kicad.schematic.delete',
      'kicad.schematic.deleteTool',
      'kicad.schematic.duplicate',
      'kicad.schematic.editValue',
      'kicad.schematic.erc',
      'kicad.schematic.export',
      'kicad.schematic.import',
      'kicad.schematic.label',
      'kicad.schematic.mirrorX',
      'kicad.schematic.mirrorY',
      'kicad.schematic.netlist',
      'kicad.schematic.new',
      'kicad.schematic.nudgeDown',
      'kicad.schematic.nudgeLeft',
      'kicad.schematic.nudgeRight',
      'kicad.schematic.nudgeUp',
      'kicad.schematic.paste',
      'kicad.schematic.rotate',
      'kicad.schematic.select',
      'kicad.schematic.wire',
      'kicad.schematic.zoomFit',
      'kicad.schematic.zoomIn',
      'kicad.schematic.zoomOut',
      'kicad.scripting.run',
      'kicad.simulation.run',
      'kicad.symbol.addPin',
      'kicad.symbol.check',
      'kicad.updatePcb',
    ]);
    expect(
      resolveKeymap('dockflow')
        .map((binding) => binding.commandId)
        .sort(),
    ).toEqual([...pcbCommandsIds].sort());
    expect(
      resolveKeymap('kicad')
        .map((binding) => binding.commandId)
        .sort(),
    ).toEqual([...pcbCommandsIds].sort());
    for (const editor of ['global', 'schematic', 'pcb', 'symbol', 'footprint', 'simulation']) {
      expect(PCB_COMMANDS.some((command) => command.editor === editor)).toBe(true);
    }
    const kicad = Object.fromEntries(PCB_COMMANDS.map((c) => [c.id, c.kicadBinding]));
    expect(kicad['kicad.schematic.addSymbol']).toBe('a');
    expect(kicad['kicad.schematic.wire']).toBe('w');
    expect(kicad['kicad.schematic.label']).toBe('l');
    expect(kicad['kicad.pcb.route']).toBe('x');
    expect(kicad['kicad.pcb.via']).toBe('v');
    expect(kicad['kicad.pcb.fillZones']).toBe('b');
    expect(kicad['kicad.updatePcb']).toBe('f8');
  });

  test('both presets are conflict-free; overrides and globals conflict', () => {
    expect(findKeymapConflicts(resolveKeymap('dockflow'))).toEqual([]);
    expect(findKeymapConflicts(resolveKeymap('kicad'))).toEqual([]);
    // Same key in different sub-editors is fine (rotate r/r, delete).
    const clash = resolveKeymap('kicad', { 'kicad.schematic.wire': 'a' });
    const conflicts = findKeymapConflicts(clash);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.commandIds).toContain('kicad.schematic.addSymbol');
    expect(conflicts[0]?.commandIds).toContain('kicad.schematic.wire');
    // A global override conflicts inside every editor it lands in.
    const globalClash = resolveKeymap('kicad', { 'kicad.updatePcb': 'w' });
    expect(findKeymapConflicts(globalClash).length).toBeGreaterThanOrEqual(1);
    // Unbinding removes the conflict and reports source.
    const unbound = resolveKeymap('kicad', { 'kicad.schematic.wire': '' });
    expect(unbound.find((e) => e.commandId === 'kicad.schematic.wire')?.source).toBe('unbound');
    expect(validateBinding('mod+shift+k')).toBe(true);
    expect(validateBinding('mod+k z')).toBe(true);
    expect(validateBinding('banana+split')).toBe(false);
    const invalid = resolveKeymap('dockflow', { 'kicad.annotate': 'banana+split' });
    expect(invalid.find((e) => e.commandId === 'kicad.annotate')?.binding).toBe('');
  });

  test('themes include high contrast + colourblind with contrast maths', () => {
    expect(PCB_THEMES.map((t) => t.kind)).toContain('high-contrast');
    expect(PCB_THEMES.map((t) => t.kind)).toContain('colourblind');
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 1);
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5);
    for (const theme of PCB_THEMES) {
      const report = themeContrastReport(theme);
      expect(report.length).toBeGreaterThanOrEqual(10);
      const text = report.find((e) => e.surface === 'schematic' && e.role === 'text');
      expect(text?.passesAa).toBe(true);
    }
    const colourblind = themeById('colourblind-safe');
    expect(Object.values(colourblind.board.layers)).toContain(COLOURBLIND_PALETTE[0]);
    const assigned = assignLayerColours(['F.Cu', 'User.9'], colourblind);
    expect(assigned['F.Cu']).toBe(colourblind.board.layers['F.Cu']);
    expect(assigned['User.9']).toBeTruthy();
    expect(themeById('nope').id).toBe('dockflow-dark');
  });

  test('preferences normalise junk and clamp ranges', () => {
    const prefs = normalizePcbPreferences({
      keymapPreset: 'kicad',
      schematicTheme: 'high-contrast-dark',
      boardTheme: 'bogus',
      gridMm: { schematic: 2.54, pcb: -5 },
      fontScale: 99,
      decimals: 3.6,
      unit: 'mil',
      cursor: 'dot',
      textFont: '',
      snapToGrid: 'yes',
    });
    expect(prefs.keymapPreset).toBe('kicad');
    expect(prefs.boardTheme).toBe('dockflow-dark');
    expect(prefs.gridMm.schematic).toBe(2.54);
    expect(prefs.gridMm.pcb).toBe(0.01);
    expect(prefs.fontScale).toBe(1.6);
    expect(prefs.decimals).toBe(4);
    expect(prefs.textFont).toBe('sans-serif');
    expect(prefs.snapToGrid).toBe(true);
    expect(normalizePcbPreferences(null).unit).toBe('mm');
    expect(snapValue(1.3, 1.27, true)).toBeCloseTo(1.27);
    expect(snapValue(1.3, 1.27, false)).toBe(1.3);
  });

  test('locale measurement formatting and parsing round-trip', () => {
    expect(formatMeasurement(25.4, 'inch', 'en', 2)).toBe('1.00 inch');
    expect(formatMeasurement(25.4, 'mil', 'en', 0)).toBe('1,000 mil');
    expect(formatMeasurement(1.27, 'mm', 'sk', 2)).toContain('1,27');
    expect(formatMeasurement(Number.NaN, 'mm', 'en')).toBe('—');
    expect(parseMeasurement('50 mil')).toBeCloseTo(1.27);
    expect(parseMeasurement('0,1 inch')).toBeCloseTo(2.54);
    expect(parseMeasurement('2.54')).toBeCloseTo(2.54);
    expect(parseMeasurement('banana')).toBeNull();
  });

  test('help and omnibar search cover commands, nets, sheets', () => {
    expect(searchPcbHelp('route')[0]?.id).toBe('kicad.pcb.route');
    expect(searchPcbHelp('hotkey').some((r) => r.kind === 'topic')).toBe(true);
    expect(searchPcbHelp('')).toEqual([]);
    const entries = searchPcbOmnibar(
      {
        symbols: [{ libId: 'Device:R', description: 'Resistor' }],
        footprints: [{ libId: 'Resistor_SMD:R_0603', description: '0603' }],
        nets: ['GND', 'VCC'],
        sheets: ['power'],
      },
      'r',
    );
    expect(entries.some((e) => e.kind === 'symbol')).toBe(true);
    expect(entries.some((e) => e.kind === 'footprint')).toBe(true);
    const net = searchPcbOmnibar(
      { symbols: [], footprints: [], nets: ['GND'], sheets: ['power'] },
      'gnd',
    );
    expect(net[0]?.kind).toBe('net');
    const sheet = searchPcbOmnibar(
      { symbols: [], footprints: [], nets: [], sheets: ['power'] },
      'power',
    );
    expect(sheet[0]?.kind).toBe('sheet');
  });

  test('context targets map to real catalogue commands', () => {
    const ids = new Set(PCB_COMMANDS.map((c) => c.id));
    for (const target of [
      'kicad-symbol',
      'kicad-wire',
      'kicad-label',
      'kicad-footprint',
      'kicad-pad',
      'kicad-track',
      'kicad-via',
      'kicad-zone',
      'kicad-net',
      'kicad-sheet',
      'kicad-canvas',
    ]) {
      const commands = contextCommandIdsFor(target);
      expect(commands.length).toBeGreaterThan(0);
      for (const id of commands) expect(ids.has(id)).toBe(true);
    }
    expect(contextCommandIdsFor('unknown')).toEqual([]);
  });

  test('announcements localise EN/CS/SK', () => {
    expect(selectionAnnouncement({ label: 'R1', x: 25.4, y: 12.7 }, 'en')).toContain('R1');
    expect(selectionAnnouncement(null, 'cs')).toContain('Výběr');
    expect(selectionAnnouncement(null, 'sk')).toContain('Výber');
    expect(netAnnouncement('GND', 4, 'en')).toContain('GND');
    expect(markerAnnouncement([], 'ERC', 'en')).toContain('clean');
    expect(
      markerAnnouncement([{ severity: 'error', message: 'Pin unconnected' }], 'ERC', 'en'),
    ).toContain('Pin unconnected');
  });

  test('keyboard-only selection operations', () => {
    const items: PlaceableItem[] = [
      { uuid: 'b', x: 10, y: 10, angle: 0 },
      { uuid: 'a', x: 0, y: 0, angle: 270 },
    ];
    expect(nudgeItem(items, 'a', 1.27, 0)[1]?.x).toBeCloseTo(1.27);
    expect(rotateItem(items, 'a')[1]?.angle).toBe(0);
    expect(mirrorItem(items, 'a', 'x')[1]?.mirror).toBe('x');
    expect(mirrorItem(mirrorItem(items, 'a', 'x'), 'a', 'x')[1]?.mirror).toBeUndefined();
    expect(cycleSelection(items, null)).toBe('a');
    expect(cycleSelection(items, 'a')).toBe('b');
    expect(cycleSelection(items, 'b')).toBe('a');
    expect(cycleSelection(items, 'a', -1)).toBe('b');
    expect(cycleSelection([], null)).toBeNull();
  });
});
