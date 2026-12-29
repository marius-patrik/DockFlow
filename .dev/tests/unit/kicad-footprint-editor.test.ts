import { describe, expect, test } from 'bun:test';
import { instantiateFootprint } from '../../../packages/client/src/lib/kicad/board';
import {
  applyPadArray,
  applyPadTable,
  bgaBallMap,
  builtinEditableFootprints,
  checkFootprint,
  copyFootprintToLibrary,
  depopulateBalls,
  exportFootprint,
  exportFootprintLibrary,
  footprintFromBoardInstance,
  footprintLibraryTree,
  generateCourtyard,
  importFootprint,
  importFootprintLibrary,
  ipc7351Name,
  padArrayPads,
  padTableTsv,
  pinPadMapping,
  polarityMarker,
  searchFootprints,
  wizardFootprint,
} from '../../../packages/client/src/lib/kicad/footprint-editor';

describe('kicad footprint editor', () => {
  test('wizards: chip, SOIC numbering, DIP pin-1 rect', () => {
    const chip = wizardFootprint({ kind: 'chip', name: 'R_0603' });
    expect(chip.pads.map((pad) => pad.number)).toEqual(['1', '2']);
    const soic = wizardFootprint({ kind: 'soic', name: 'SOIC-8', pinCount: 8 });
    expect(soic.pads).toHaveLength(8);
    // Pin 1 top-left, pin 8 top-right (dual-row numbering).
    const pin1 = soic.pads.find((pad) => pad.number === '1');
    const pin8 = soic.pads.find((pad) => pad.number === '8');
    expect(pin1?.x).toBeLessThan(0);
    expect(pin8?.x).toBeGreaterThan(0);
    expect(pin1?.y).toBe(pin8?.y);
    const dip = wizardFootprint({ kind: 'dip', name: 'DIP-8', pinCount: 8 });
    expect(dip.type).toBe('through_hole');
    expect(dip.pads.find((pad) => pad.number === '1')?.shape).toBe('rect');
    expect(dip.pads.every((pad) => pad.drill === 0.8)).toBe(true);
  });

  test('QFN exposed pad with thermal via array', () => {
    const qfn = wizardFootprint({
      kind: 'qfn',
      name: 'QFN-32',
      pinCount: 32,
      bodyWidth: 5,
      exposedPad: 3.1,
      thermalVias: 3,
    });
    expect(qfn.pads.filter((pad) => pad.number === 'EP')).toHaveLength(10); // 1 EP + 9 vias
    const ep = qfn.pads.find((pad) => pad.number === 'EP' && pad.type === 'smd');
    expect(ep?.solderPasteRatio).toBe(0.5);
    expect(ep?.zoneConnection).toBe('solid');
    const issues = checkFootprint(qfn);
    expect(issues.filter((issue) => issue.severity === 'error')).toHaveLength(0);
  });

  test('BGA ball map + depopulation', () => {
    const bga = wizardFootprint({
      kind: 'bga',
      name: 'BGA-64',
      rows: 8,
      cols: 8,
      depopulate: ['A1', 'H8'],
    });
    expect(bga.pads).toHaveLength(62);
    const map = bgaBallMap(bga, 8, 8);
    expect(map.find((ball) => ball.number === 'A1')?.populated).toBe(false);
    expect(map.find((ball) => ball.number === 'B2')?.populated).toBe(true);
    // JEDEC row letters skip I/O/Q/S/X/Z: row 9 (index 8) is J.
    expect(bgaBallMap(bga, 10, 1)[8]?.number).toBe('J1');
    expect(depopulateBalls(bga, ['B2']).pads).toHaveLength(61);
  });

  test('pad arrays: grid numbering schemes + circular', () => {
    const template = wizardFootprint({ kind: 'chip', name: 'X' }).pads[0] as never;
    const serpentine = padArrayPads({
      kind: 'grid',
      rows: 2,
      cols: 3,
      numbering: 'serpentine',
      template,
    });
    expect(serpentine.map((pad) => pad.number)).toEqual(['1', '2', '3', '6', '5', '4']);
    const alpha = padArrayPads({
      kind: 'grid',
      rows: 2,
      cols: 2,
      numbering: 'alphanumeric',
      template,
    });
    expect(alpha.map((pad) => pad.number)).toEqual(['A1', 'A2', 'B1', 'B2']);
    const circular = padArrayPads({
      kind: 'circular',
      count: 4,
      radius: 5,
      numbering: 'row',
      template,
    });
    expect(circular[0]?.y).toBe(-5);
    expect(circular[1]?.x).toBe(5);
    const applied = applyPadArray(wizardFootprint({ kind: 'chip', name: 'ARR' }), {
      kind: 'linear',
      count: 5,
      numbering: 'row',
      template,
    });
    expect(applied.pads).toHaveLength(5);
  });

  test('checker: courtyard, silk-over-pad, duplicates, drill', () => {
    const broken = wizardFootprint({ kind: 'soic', name: 'BROKEN', pinCount: 8 });
    broken.graphics = broken.graphics.filter((g) => !g.layer.endsWith('.CrtYd'));
    broken.pads.push({ ...(broken.pads[0] as object), x: 20 } as never);
    const rules = checkFootprint(broken).map((issue) => issue.rule);
    expect(rules).toContain('courtyard');
    expect(rules).toContain('pad-numbering');

    const silk = wizardFootprint({ kind: 'chip', name: 'SILK' });
    const pad = silk.pads[0] as { x: number; y: number };
    silk.graphics.push({
      kind: 'fp_line',
      layer: 'F.SilkS',
      width: 0.12,
      start: [pad.x - 1, pad.y],
      end: [pad.x + 1, pad.y],
    });
    expect(checkFootprint(silk).some((issue) => issue.rule === 'silk-over-pad')).toBe(true);

    const fixed = generateCourtyard(broken, 0.5);
    expect(checkFootprint(fixed).some((issue) => issue.rule === 'courtyard')).toBe(false);
  });

  test('IPC-7351 naming + pin/pad mapping', () => {
    expect(
      ipc7351Name({
        family: 'QFN',
        pinCount: 32,
        bodyWidth: 5,
        bodyLength: 5,
        height: 0.8,
        pitch: 0.5,
        exposedPad: 3.1,
      }),
    ).toBe('QFN-32-0500X0500X0080-P0050-EP0310X0310-N');
    const qfn = wizardFootprint({ kind: 'qfn', name: 'QFN-8', pinCount: 8, bodyWidth: 3 });
    const pins = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
    const mapping = pinPadMapping(pins, qfn);
    expect(mapping.matched).toHaveLength(8);
    expect(mapping.pinsWithoutPads).toEqual(['9']);
    expect(mapping.padsWithoutPins).toEqual([]); // EP excluded
    expect(mapping.ok).toBe(false);
  });

  test('library tree/search/copy + .pretty round-trip with model transform', () => {
    const library = builtinEditableFootprints();
    expect(footprintLibraryTree(library).length).toBeGreaterThan(3);
    expect(searchFootprints(library, 'qfn')).toHaveLength(1);
    const copied = copyFootprintToLibrary(library[0] as never, 'Mine');
    expect(copied.libId.startsWith('Mine:')).toBe(true);

    const qfn = wizardFootprint({ kind: 'qfn', name: 'QFN-32', pinCount: 32, bodyWidth: 5 });
    qfn.models = [
      { path: '${KICAD9_3DMODEL_DIR}/QFN.step', offset: [0, 0, 0.4], rotate: [0, 0, 90] },
    ];
    qfn.pads[0] = {
      ...(qfn.pads[0] as object),
      clearance: 0.2,
      solderMaskMargin: 0.05,
      zoneConnection: 'thermal_reliefs',
    } as never;
    const text = exportFootprint(qfn);
    const back = importFootprint(text, 'Package_DFN_QFN');
    expect(back.pads).toHaveLength(qfn.pads.length);
    expect(back.models[0]?.rotate).toEqual([0, 0, 90]);
    expect(back.models[0]?.offset).toEqual([0, 0, 0.4]);
    expect(back.pads[0]?.clearance).toBe(0.2);
    expect(back.pads[0]?.zoneConnection).toBe('thermal_reliefs');

    const files = exportFootprintLibrary([qfn]);
    expect(files[0]?.path).toBe('QFN-32.kicad_mod');
    const imported = importFootprintLibrary([...files, { path: 'bad.kicad_mod', text: '(nope' }]);
    expect(imported.footprints).toHaveLength(1);
    expect(imported.errors).toHaveLength(1);
  });

  test('pad table TSV + polarity + import from board', () => {
    const soic = wizardFootprint({ kind: 'soic', name: 'SOIC-8', pinCount: 8 });
    const edited = applyPadTable(soic, padTableTsv(soic).replace('\t-2.35\t', '\t-2.5\t'));
    expect(edited.pads.find((pad) => pad.number === '1')?.x).toBe(-2.5);
    const marked = polarityMarker(soic);
    expect(marked.graphics.some((g) => g.kind === 'fp_text' && g.text === '+')).toBe(true);

    const instance = instantiateFootprint('Resistor_SMD:R_0603_1608Metric', 'R1', '10k', 10, 20);
    const imported = footprintFromBoardInstance(instance);
    expect(imported.name).toBe('R_0603_1608Metric');
    expect(imported.pads.length).toBe(instance.pads.length);
    expect(Math.abs(imported.pads[0]?.x ?? 99)).toBeLessThan(5);
  });
});
