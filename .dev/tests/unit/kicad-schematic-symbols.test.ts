import { describe, expect, test } from 'bun:test';
import { annotateSchematic } from '../../../packages/client/src/lib/kicad/annotate-schematic';
import { applySymbolProperties } from '../../../packages/client/src/lib/kicad/apply-symbol-properties';
import { changeSymbol } from '../../../packages/client/src/lib/kicad/change-symbol';
import { chooserEntries } from '../../../packages/client/src/lib/kicad/chooser-entries';
import { displayReference } from '../../../packages/client/src/lib/kicad/display-reference';
import { normalizeSymbolChooserState } from '../../../packages/client/src/lib/kicad/normalize-symbol-chooser-state';
import { pinTable } from '../../../packages/client/src/lib/kicad/pin-table';
import { placeSymbolUnit } from '../../../packages/client/src/lib/kicad/place-symbol-unit';
import { recordRecentSymbol } from '../../../packages/client/src/lib/kicad/record-recent-symbol';
import { remainingUnits } from '../../../packages/client/src/lib/kicad/remaining-units';
import { runErcFull } from '../../../packages/client/src/lib/kicad/run-erc-full';
import {
  compileNets,
  emptySchematic,
  parseSchematic,
  placedPins,
  runErc,
  serializeSchematic,
} from '../../../packages/client/src/lib/kicad/schematic';
import { swapGates } from '../../../packages/client/src/lib/kicad/swap-gates';
import { swapUnits } from '../../../packages/client/src/lib/kicad/swap-units';
import {
  BUILTIN_SYMBOLS,
  parseSymbolDef,
  symbolBodyStyles,
  symbolDefToSexpr,
  symbolPinsFor,
  symbolUnitCount,
} from '../../../packages/client/src/lib/kicad/symbol-library';
import { symbolLinkStatus } from '../../../packages/client/src/lib/kicad/symbol-link-status';
import { symbolProperties } from '../../../packages/client/src/lib/kicad/symbol-properties';
import { toggleFavouriteSymbol } from '../../../packages/client/src/lib/kicad/toggle-favourite-symbol';
import { unitSuffix } from '../../../packages/client/src/lib/kicad/unit-suffix';
import { updateSymbolsFromLibrary } from '../../../packages/client/src/lib/kicad/update-symbols-from-library';

const def = (libId: string) => {
  const found = BUILTIN_SYMBOLS.find((symbol) => symbol.libId === libId);
  if (!found) throw new Error(libId);
  return found;
};

describe('chooser', () => {
  test('ranking, recents and favourites', () => {
    expect(chooserEntries(BUILTIN_SYMBOLS, 'resistor')[0]?.def.libId).toBe('Device:R');
    expect(chooserEntries(BUILTIN_SYMBOLS, '74HC00')[0]?.unitCount).toBe(5);
    expect(chooserEntries(BUILTIN_SYMBOLS, 'nand gate')[0]?.def.libId).toBe('Logic:74HC00');
    let state = normalizeSymbolChooserState({ recents: ['Device:C', 42], favourites: 'junk' });
    expect(state).toEqual({ recents: ['Device:C'], favourites: [] });
    state = recordRecentSymbol(state, 'Device:R');
    state = toggleFavouriteSymbol(state, 'Device:L');
    const entries = chooserEntries(BUILTIN_SYMBOLS, '', state);
    expect(entries[0]?.def.libId).toBe('Device:L'); // favourite first
    expect(entries.find((entry) => entry.def.libId === 'Device:R')?.recent).toBe(true);
    state = toggleFavouriteSymbol(state, 'Device:L');
    expect(state.favourites).toEqual([]);
  });
});

describe('multi-unit placement', () => {
  test('74HC00 units, suffixes, remaining, De Morgan pins', () => {
    const nand = def('Logic:74HC00');
    expect(symbolUnitCount(nand)).toBe(5);
    expect(symbolBodyStyles(nand)).toEqual([1, 2]);
    expect(symbolPinsFor(nand, 1, 1).map((pin) => pin.number)).toEqual(['1', '2', '3']);
    expect(symbolPinsFor(nand, 3, 2).map((pin) => pin.number)).toEqual(['9', '10', '8']);
    expect(symbolPinsFor(nand, 5, 1).map((pin) => pin.name)).toEqual(['VCC', 'GND']);
    let schematic = emptySchematic();
    const first = placeSymbolUnit(schematic, nand, { x: 25.4, y: 25.4, unit: 1 });
    schematic = first.schematic;
    expect(first.placed.reference).toBe('U1');
    expect(first.nextUnit).toBe(2);
    expect(displayReference(schematic, first.placed)).toBe('U1A');
    const second = placeSymbolUnit(schematic, nand, {
      x: 50.8,
      y: 25.4,
      unit: 2,
      bodyStyle: 2,
      reference: 'U1',
    });
    schematic = second.schematic;
    expect(displayReference(schematic, second.placed)).toBe('U1B');
    expect(remainingUnits(schematic, nand, 'U1')).toEqual([3, 4, 5]);
    expect(placedPins(schematic, second.placed).map((pin) => pin.number)).toEqual(['4', '5', '6']);
    // Same reference, distinct units: not a duplicate; same unit twice is.
    expect(runErc(schematic).some((marker) => marker.rule === 'duplicate_reference')).toBe(false);
    const dupe = placeSymbolUnit(schematic, nand, { x: 0, y: 0, unit: 2, reference: 'U1' });
    expect(runErc(dupe.schematic).some((marker) => marker.rule === 'duplicate_reference')).toBe(
      true,
    );
    expect(unitSuffix(27)).toBe('AA');
  });

  test('unit and gate swap keep placements', () => {
    const nand = def('Logic:74HC00');
    let schematic = emptySchematic();
    const a = placeSymbolUnit(schematic, nand, { x: 10, y: 10, unit: 1 });
    schematic = a.schematic;
    const b = placeSymbolUnit(schematic, nand, { x: 40, y: 10, unit: 3, reference: 'U1' });
    schematic = b.schematic;
    const swapped = swapUnits(schematic, a.placed.uuid, b.placed.uuid);
    expect(swapped.swapped).toBe(true);
    const moved = swapped.schematic.symbols.find((symbol) => symbol.uuid === a.placed.uuid);
    expect(moved?.unit).toBe(3);
    expect(moved?.x).toBe(10);
    const back = swapGates(swapped.schematic, 'U1', 1, 3);
    expect(back.swapped).toBe(true);
    expect(swapGates(schematic, 'U1', 1, 4).swapped).toBe(false);
    const resistor = placeSymbolUnit(schematic, def('Device:R'), { x: 0, y: 40 });
    expect(swapUnits(resistor.schematic, a.placed.uuid, resistor.placed.uuid).swapped).toBe(false);
  });

  test('annotate keeps one reference per package', () => {
    const nand = def('Logic:74HC00');
    let schematic = emptySchematic();
    schematic = placeSymbolUnit(schematic, nand, {
      x: 10,
      y: 10,
      unit: 2,
      reference: 'U?',
    }).schematic;
    schematic = placeSymbolUnit(schematic, nand, {
      x: 40,
      y: 10,
      unit: 1,
      reference: 'U?',
    }).schematic;
    const { schematic: annotated } = annotateSchematic(schematic, { existing: 'reset' });
    expect(new Set(annotated.symbols.map((symbol) => symbol.reference))).toEqual(new Set(['U1']));
  });

  test('body style round-trips through .kicad_sch (convert + body_style)', () => {
    const nand = def('Logic:74HC00');
    const placed = placeSymbolUnit(emptySchematic(), nand, {
      x: 25.4,
      y: 25.4,
      unit: 2,
      bodyStyle: 2,
    });
    const text = serializeSchematic(placed.schematic);
    expect(text).toContain('(convert 2)');
    const back = parseSchematic(text);
    expect(back.symbols[0]?.unit).toBe(2);
    expect(back.symbols[0]?.bodyStyle).toBe(2);
    expect(placedPins(back, back.symbols[0] as never).map((pin) => pin.number)).toEqual([
      '4',
      '5',
      '6',
    ]);
    const newer = parseSchematic(text.replace('(convert 2)', '(body_style 2)'));
    expect(newer.symbols[0]?.bodyStyle).toBe(2);
    // Embedded definition round-trips units/styles.
    const embedded = back.embeddedSymbols.find((entry) => entry.libId === 'Logic:74HC00');
    expect(embedded && symbolUnitCount(embedded)).toBe(5);
    expect(embedded && symbolPinsFor(embedded, 4, 2).map((pin) => pin.number)).toEqual([
      '12',
      '13',
      '11',
    ]);
  });

  test('symbol definition sexpr round-trip preserves units and styles', () => {
    const nand = def('Logic:74HC00');
    const back = parseSymbolDef(symbolDefToSexpr(nand));
    expect(symbolUnitCount(back)).toBe(5);
    expect(symbolBodyStyles(back)).toEqual([1, 2]);
    expect(back.datasheet).toContain('sn74hc00');
    expect(back.footprintFilters).toContain('SOIC*14*');
  });
});

describe('pin table, change, update, link status', () => {
  test('pin table shows compiled nets and no-connect', () => {
    let schematic = emptySchematic();
    const resistor = placeSymbolUnit(schematic, def('Device:R'), { x: 25.4, y: 25.4 });
    schematic = resistor.schematic;
    const pins = placedPins(schematic, resistor.placed);
    schematic = {
      ...schematic,
      labels: [{ uuid: 'l1', text: 'VCC', x: pins[0]?.x ?? 0, y: pins[0]?.y ?? 0, kind: 'label' }],
      noConnects: [{ uuid: 'n1', x: pins[1]?.x ?? 0, y: pins[1]?.y ?? 0 }],
    };
    const rows = pinTable(schematic, resistor.placed.uuid);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.net).toBe('VCC');
    expect(rows[1]?.noConnect).toBe(true);
    expect(compileNets(schematic).some((net) => net.name === 'VCC')).toBe(true);
  });

  test('change symbol merge modes keep placement', () => {
    let schematic = emptySchematic();
    const placed = placeSymbolUnit(schematic, def('Device:R'), { x: 10, y: 20 });
    schematic = {
      ...placed.schematic,
      symbols: placed.schematic.symbols.map((symbol) => ({
        ...symbol,
        value: '10k',
        fields: [{ name: 'MPN', value: 'RC0603', visible: false }],
      })),
    };
    const keep = changeSymbol(schematic, placed.placed.uuid, def('Device:C'), 'keep');
    expect(keep.changed).toBe(true);
    expect(keep.schematic.symbols[0]).toMatchObject({
      libId: 'Device:C',
      reference: 'R1',
      value: '10k',
      x: 10,
      y: 20,
    });
    expect(keep.schematic.symbols[0]?.fields).toHaveLength(1);
    const reset = changeSymbol(schematic, placed.placed.uuid, def('Device:C'), 'reset');
    expect(reset.schematic.symbols[0]?.value).toBe('C');
    expect(reset.schematic.symbols[0]?.fields).toBeUndefined();
    const library = changeSymbol(schematic, placed.placed.uuid, def('Device:C'), 'library');
    expect(library.schematic.symbols[0]?.footprint).toContain('Capacitor');
    expect(library.schematic.symbols[0]?.fields).toHaveLength(1);
  });

  test('link status and update from library', () => {
    const stale = { ...def('Device:R'), description: 'Old resistor', footprint: 'Old:R' };
    let schematic = emptySchematic();
    const placed = placeSymbolUnit(schematic, stale, { x: 10, y: 10 });
    schematic = placed.schematic;
    const missing = placeSymbolUnit(
      schematic,
      { ...def('Device:C'), libId: 'Custom:Widget' },
      { x: 30, y: 10 },
    );
    schematic = { ...missing.schematic, embeddedSymbols: placed.schematic.embeddedSymbols };
    const statuses = symbolLinkStatus(schematic);
    expect(statuses.find((entry) => entry.libId === 'Device:R')?.status).toBe('changed');
    expect(statuses.find((entry) => entry.libId === 'Custom:Widget')?.status).toBe('missing');
    const updated = updateSymbolsFromLibrary(schematic, BUILTIN_SYMBOLS, { mode: 'library' });
    expect(updated.updated).toContain('Device:R');
    expect(updated.missing).toContain('Custom:Widget');
    expect(
      symbolLinkStatus(updated.schematic).find((entry) => entry.libId === 'Device:R')?.status,
    ).toBe('current');
    const again = updateSymbolsFromLibrary(updated.schematic, BUILTIN_SYMBOLS, {});
    expect(again.unchanged).toContain('Device:R');
  });
});

describe('properties contract', () => {
  test('apply validates, reorders fields, flags, duplicate refusal', () => {
    let schematic = emptySchematic();
    const a = placeSymbolUnit(schematic, def('Device:R'), { x: 10, y: 10 });
    schematic = a.schematic;
    const b = placeSymbolUnit(schematic, def('Device:R'), { x: 30, y: 10 });
    schematic = b.schematic;
    const properties = symbolProperties(schematic, a.placed.uuid);
    expect(properties?.reference).toBe('R1');
    if (!properties) throw new Error('properties');
    const applied = applySymbolProperties(schematic, a.placed.uuid, {
      ...properties,
      value: '4k7',
      angle: 100,
      mirror: 'y',
      dnp: true,
      inBom: false,
      onBoard: false,
      excludeFromSim: true,
      fields: [
        { name: 'Tolerance', value: '1%', visible: true },
        { name: 'MPN', value: 'RC0603', visible: false },
        { name: 'mpn', value: 'dupe', visible: false },
      ],
    });
    expect(applied.applied).toBe(true);
    expect(applied.schematic.symbols[0]).toMatchObject({
      value: '4k7',
      angle: 90,
      mirror: 'y',
      dnp: true,
      inBom: false,
      onBoard: false,
      excludeFromSim: true,
    });
    expect(applied.schematic.symbols[0]?.fields?.map((field) => field.name)).toEqual([
      'Tolerance',
      'MPN',
    ]);
    const dupe = applySymbolProperties(schematic, a.placed.uuid, {
      ...properties,
      reference: 'R2',
    });
    expect(dupe.applied).toBe(false);
    expect(dupe.message).toContain('already used');
    const roundTrip = parseSchematic(serializeSchematic(applied.schematic));
    expect(roundTrip.symbols[0]?.fields?.map((field) => field.name)).toEqual(['Tolerance', 'MPN']);
    expect(roundTrip.symbols[0]?.excludeFromSim).toBe(true);
  });
});

describe('power flag and utility symbols', () => {
  test('PWR_FLAG drives a power net for ERC and does not name it', () => {
    let schematic = emptySchematic();
    const opamp = placeSymbolUnit(schematic, def('Amplifier_Operational:OPAMP'), {
      x: 50.8,
      y: 50.8,
    });
    schematic = opamp.schematic;
    const vplus = placedPins(schematic, opamp.placed).find((pin) => pin.name === 'V+');
    if (!vplus) throw new Error('V+ pin');
    expect(
      runErcFull(schematic).some(
        (marker) => marker.rule === 'power_pin_not_driven' && marker.message.includes('Pin 7'),
      ),
    ).toBe(true);
    const flag = placeSymbolUnit(schematic, def('power:PWR_FLAG'), { x: vplus.x, y: vplus.y });
    schematic = flag.schematic;
    expect(
      runErcFull(schematic).some(
        (marker) => marker.rule === 'power_pin_not_driven' && marker.message.includes('Pin 7'),
      ),
    ).toBe(false);
    expect(compileNets(schematic).some((net) => net.name === 'PWR_FLAG')).toBe(false);
  });

  test('net tie, jumper, test point, mounting hole, logo built-ins', () => {
    for (const libId of [
      'Jumper:NetTie_2',
      'Jumper:Jumper_2_Bridged',
      'TestPoint:TestPoint',
      'Mechanical:MountingHole',
      'Graphic:Logo',
    ]) {
      expect(BUILTIN_SYMBOLS.some((symbol) => symbol.libId === libId)).toBe(true);
    }
    const tie = placeSymbolUnit(emptySchematic(), def('Jumper:NetTie_2'), { x: 10, y: 10 });
    expect(tie.placed.reference).toBe('NT1');
    expect(placedPins(tie.schematic, tie.placed)).toHaveLength(2);
  });
});
