import { describe, expect, test } from 'bun:test';
import { autoPlaceRemainingUnits } from '../../../packages/client/src/lib/kicad/auto-place-remaining-units';
import { classifySchematicText } from '../../../packages/client/src/lib/kicad/classify-schematic-text';
import { clearPinSwaps } from '../../../packages/client/src/lib/kicad/clear-pin-swaps';
import { directiveInventory } from '../../../packages/client/src/lib/kicad/directive-inventory';
import { netClassAssignments } from '../../../packages/client/src/lib/kicad/net-class-assignments';
import { placeNetClassDirective } from '../../../packages/client/src/lib/kicad/place-net-class-directive';
import { placeSymbolUnit } from '../../../packages/client/src/lib/kicad/place-symbol-unit';
import { removeNetClassDirective } from '../../../packages/client/src/lib/kicad/remove-net-class-directive';
import {
  compileNets,
  emptySchematic,
  parseSchematic,
  type Schematic,
  serializeSchematic,
} from '../../../packages/client/src/lib/kicad/schematic';
import { swapPins } from '../../../packages/client/src/lib/kicad/swap-pins';
import { swappablePinGroups } from '../../../packages/client/src/lib/kicad/swappable-pin-groups';
import { BUILTIN_SYMBOLS } from '../../../packages/client/src/lib/kicad/symbol-library';
import { updateNetClassDirective } from '../../../packages/client/src/lib/kicad/update-net-class-directive';

const def = (libId: string) => {
  const found = BUILTIN_SYMBOLS.find((symbol) => symbol.libId === libId);
  if (!found) throw new Error(libId);
  return found;
};

const gate = (): { schematic: Schematic; uuid: string } => {
  const placed = placeSymbolUnit(emptySchematic(), def('Logic:74HC00'), { x: 50.8, y: 50.8 });
  return { schematic: placed.schematic, uuid: placed.placed.uuid };
};

describe('pin swapping', () => {
  test('groups, swap, compose, restore, eligibility', () => {
    const { schematic, uuid } = gate();
    const groups = swappablePinGroups(schematic, uuid);
    expect(
      groups.find((group) => group.electricalType === 'input')?.pins.map((p) => p.number),
    ).toEqual(['1', '2']);
    const swapped = swapPins(schematic, uuid, '1', '2');
    expect(swapped.swapped).toBe(true);
    expect(swapped.pinSwaps).toEqual({ '1': '2', '2': '1' });
    // Net compilation sees effective numbers at the physical positions.
    const withLabel: Schematic = {
      ...swapped.schematic,
      labels: [{ uuid: 'l1', text: 'IN_A', x: 50.8 - 7.62, y: 50.8 - 2.54, kind: 'label' }],
    };
    const pinsAt = compileNets(withLabel).flatMap((net) => net.pins.map((pin) => pin.pin));
    expect(pinsAt).toContain('2');
    const restored = swapPins(swapped.schematic, uuid, '1', '2');
    expect(restored.pinSwaps).toEqual({});
    expect(restored.schematic.symbols[0]?.pinSwaps).toBeUndefined();
    expect(swapPins(schematic, uuid, '1', '3').swapped).toBe(false); // input vs output
    expect(swapPins(schematic, uuid, '1', '1').swapped).toBe(false);
    expect(swapPins(schematic, uuid, '1', '9').swapped).toBe(false); // other unit
    expect(clearPinSwaps(swapped.schematic, uuid).pinSwaps).toEqual({});
  });

  test('pin swaps round-trip through .kicad_sch', () => {
    const { schematic, uuid } = gate();
    const swapped = swapPins(schematic, uuid, '1', '2').schematic;
    const text = serializeSchematic(swapped);
    expect(text).toContain('dockflow_pin_swaps');
    expect(parseSchematic(text).symbols[0]?.pinSwaps).toEqual({ '1': '2', '2': '1' });
  });
});

describe('unit auto-placement', () => {
  test('places remaining units in a grid, skipping occupied cells', () => {
    const { schematic } = gate();
    const blocker = placeSymbolUnit(schematic, def('Device:R'), { x: 50.8 + 20.32, y: 50.8 });
    const result = autoPlaceRemainingUnits(blocker.schematic, 'U1', { columns: 2 });
    expect(result.placed.map((entry) => entry.unit)).toEqual([2, 3, 4, 5]);
    const positions = new Set(result.placed.map((entry) => `${entry.x},${entry.y}`));
    expect(positions.size).toBe(4);
    expect(autoPlaceRemainingUnits(result.schematic, 'U1').placed).toEqual([]);
    expect(autoPlaceRemainingUnits(result.schematic, 'R1').message).toContain('single-unit');
    expect(autoPlaceRemainingUnits(result.schematic, 'U9').placed).toEqual([]);
  });
});

describe('net-class directives', () => {
  const wired = (): Schematic => {
    const resistor = placeSymbolUnit(emptySchematic(), def('Device:R'), { x: 50.8, y: 50.8 });
    return {
      ...resistor.schematic,
      labels: [{ uuid: 'l1', text: 'VBUS', x: 50.8, y: 50.8 - 3.81, kind: 'label' }],
    };
  };

  test('place, assign, priority, conflict, update, remove', () => {
    let schematic = wired();
    const placed = placeNetClassDirective(schematic, {
      x: 50.8,
      y: 50.8 - 3.81,
      netClass: 'Power',
      ruleParams: { clearance: 0.3, trackWidth: 0.5 },
    });
    expect(placed.directive?.kind).toBe('netclass_flag');
    schematic = placed.schematic;
    let assignment = netClassAssignments(schematic).find((entry) => entry.net === 'VBUS');
    expect(assignment?.netClass).toBe('Power');
    expect(assignment?.ruleParams).toMatchObject({ clearance: 0.3, trackWidth: 0.5 });
    // The flag never names a net.
    expect(compileNets(schematic).some((net) => net.name === 'Power')).toBe(false);
    // Equal-priority disagreement is a stated conflict; priority resolves it.
    schematic = placeNetClassDirective(schematic, {
      x: 50.8,
      y: 50.8 - 3.81,
      netClass: 'Signal',
    }).schematic;
    assignment = netClassAssignments(schematic).find((entry) => entry.net === 'VBUS');
    expect(assignment?.conflicts).toEqual(['Signal']);
    const signal = schematic.labels.find((label) => label.netClass === 'Signal');
    schematic = updateNetClassDirective(schematic, signal?.uuid ?? '', {
      ruleParams: { priority: 5, viaDiameter: 0.8 },
    }).schematic;
    assignment = netClassAssignments(schematic).find((entry) => entry.net === 'VBUS');
    expect(assignment?.netClass).toBe('Signal');
    expect(assignment?.conflicts).toEqual([]);
    expect(assignment?.ruleParams).toMatchObject({ clearance: 0.3, viaDiameter: 0.8, priority: 5 });
    schematic = removeNetClassDirective(schematic, signal?.uuid ?? '').schematic;
    expect(netClassAssignments(schematic).find((entry) => entry.net === 'VBUS')?.netClass).toBe(
      'Power',
    );
    expect(placeNetClassDirective(schematic, { x: 0, y: 0, netClass: '  ' }).directive).toBeNull();
  });

  test('netclass_flag round-trips with rule parameters', () => {
    const schematic = placeNetClassDirective(wired(), {
      x: 50.8,
      y: 46.99,
      netClass: 'Power',
      ruleParams: { clearance: 0.3, diffPairGap: 0.15, priority: 2 },
    }).schematic;
    const text = serializeSchematic(schematic);
    expect(text).toContain('netclass_flag');
    const flag = parseSchematic(text).labels.find((label) => label.kind === 'netclass_flag');
    expect(flag?.netClass).toBe('Power');
    expect(flag?.ruleParams).toEqual({ clearance: 0.3, diffPairGap: 0.15, priority: 2 });
    // KiCad-authored property units parse too.
    const mil = parseSchematic(text.replace('"0.3mm"', '"12mil"')).labels.find(
      (label) => label.kind === 'netclass_flag',
    );
    expect(mil?.ruleParams?.clearance).toBeCloseTo(0.3048, 6);
  });
});

describe('directive distinction', () => {
  test('classify matrix and inventory separation', () => {
    expect(classifySchematicText('.tran 1u 10m')).toBe('spice');
    expect(classifySchematicText('.model D1 D')).toBe('spice');
    expect(classifySchematicText('netclass: Power')).toBe('netclass');
    expect(classifySchematicText('Netclass=HV')).toBe('netclass');
    expect(classifySchematicText('Hello .tran')).toBe('text');
    expect(classifySchematicText('.unknownthing 1')).toBe('text');
    const schematic: Schematic = {
      ...emptySchematic(),
      graphics: [
        { uuid: 'g1', kind: 'text', text: '.ac dec 10 1 1Meg', x: 10, y: 10 },
        { uuid: 'g2', kind: 'text', text: 'Notes here', x: 10, y: 20 },
      ],
    };
    const inventory = directiveInventory(schematic);
    expect(inventory.spiceDirectives.map((entry) => entry.uuid)).toEqual(['g1']);
    expect(inventory.plainTexts.map((entry) => entry.uuid)).toEqual(['g2']);
    expect(inventory.netClassDirectives).toEqual([]);
  });
});
