import { describe, expect, test } from 'bun:test';
import { addBusEntry } from '../../../packages/client/src/lib/kicad/add-bus-entry';
import { addWire } from '../../../packages/client/src/lib/kicad/add-wire';
import { assignNetColor } from '../../../packages/client/src/lib/kicad/assign-net-color';
import { breakWireAt } from '../../../packages/client/src/lib/kicad/break-wire-at';
import { busMembersAt } from '../../../packages/client/src/lib/kicad/bus-members-at';
import { busNameInfo } from '../../../packages/client/src/lib/kicad/bus-name-info';
import { deleteWireChain } from '../../../packages/client/src/lib/kicad/delete-wire-chain';
import { deleteWireSegment } from '../../../packages/client/src/lib/kicad/delete-wire-segment';
import { dragWireEndpoint } from '../../../packages/client/src/lib/kicad/drag-wire-endpoint';
import { dragWireSegment } from '../../../packages/client/src/lib/kicad/drag-wire-segment';
import { netAtPoint } from '../../../packages/client/src/lib/kicad/net-at-point';
import { placeLabel } from '../../../packages/client/src/lib/kicad/place-label';
import { routeWire } from '../../../packages/client/src/lib/kicad/route-wire';
import {
  compileNets,
  emptySchematic,
  expandBusMembers,
  parseSchematic,
  type Schematic,
  serializeSchematic,
} from '../../../packages/client/src/lib/kicad/schematic';
import { setBusAlias } from '../../../packages/client/src/lib/kicad/set-bus-alias';
import { snapEndpoint } from '../../../packages/client/src/lib/kicad/snap-endpoint';
import { toggleJunction } from '../../../packages/client/src/lib/kicad/toggle-junction';
import { toggleNoConnect } from '../../../packages/client/src/lib/kicad/toggle-no-connect';

function base(): Schematic {
  const schematic = emptySchematic();
  schematic.symbols = [
    {
      uuid: 'r1',
      libId: 'Device:R',
      reference: 'R1',
      value: '10k',
      footprint: '',
      x: 50.8,
      y: 50.8,
      angle: 0,
    },
  ];
  return schematic;
}

describe('kicad schematic wiring slice 28', () => {
  test('routing modes produce orthogonal, 45 degree and free points', () => {
    expect(routeWire([0, 0], [10, 5], 'orthogonal')).toEqual([
      [0, 0],
      [10, 0],
      [10, 5],
    ]);
    expect(routeWire([0, 0], [10, 5], 'diagonal45')).toEqual([
      [0, 0],
      [5, 5],
      [10, 5],
    ]);
    expect(routeWire([0, 0], [10, 5], 'free')).toEqual([
      [0, 0],
      [10, 5],
    ]);
    expect(routeWire([0, 0], [0, 5], 'diagonal45')).toEqual([
      [0, 0],
      [0, 5],
    ]);
  });

  test('endpoint snapping finds pins, wires, labels and junctions', () => {
    let schematic = base();
    schematic = addWire(schematic, [
      [25.4, 25.4],
      [76.2, 25.4],
    ]).schematic;
    schematic = placeLabel(schematic, { text: 'SIG', x: 76.2, y: 25.4 }).schematic;
    const pins = snapEndpoint(schematic, [50.8, 47], 5);
    expect(pins?.kind).toBe('pin');
    expect(snapEndpoint(schematic, [50.8, 26])?.kind).toBe('wire-segment');
    expect(snapEndpoint(schematic, [77.5, 24])?.point).toEqual([76.2, 25.4]);
    expect(snapEndpoint(schematic, [200, 200])).toBeNull();
  });

  test('T-joins gain junction dots automatically, manual toggle removes', () => {
    let schematic = addWire(base(), [
      [25.4, 25.4],
      [76.2, 25.4],
    ]).schematic;
    const joined = addWire(schematic, [
      [50.8, 25.4],
      [50.8, 50.8],
    ]);
    expect(joined.junctionsAdded).toEqual([{ x: 50.8, y: 25.4 }]);
    schematic = joined.schematic;
    expect(schematic.junctions).toHaveLength(1);
    const removed = toggleJunction(schematic, [50.8, 25.4]);
    expect(removed.placed).toBe(false);
    expect(removed.schematic.junctions).toHaveLength(0);
    const placed = toggleNoConnect(schematic, [50.8, 46.99]);
    expect(placed.placed).toBe(true);
    expect(toggleNoConnect(placed.schematic, [50.8, 46.99]).placed).toBe(false);
  });

  test('bus vector, group and alias expansion', () => {
    expect(expandBusMembers('DATA[0..3]')).toEqual(['DATA0', 'DATA1', 'DATA2', 'DATA3']);
    expect(expandBusMembers('DATA[3..0]')).toEqual(['DATA3', 'DATA2', 'DATA1', 'DATA0']);
    expect(expandBusMembers('{SDA SCL}')).toEqual(['SDA', 'SCL']);
    expect(expandBusMembers('DATA[0..]')).toBeNull();
    const schematic = setBusAlias(base(), 'CTRL', ['CS', 'CLK', 'MOSI']);
    expect(busNameInfo(schematic, 'CTRL')).toEqual({
      text: 'CTRL',
      isBus: true,
      members: ['CS', 'CLK', 'MOSI'],
    });
    expect(busNameInfo(schematic, 'DATA[').error).toContain('Invalid bus syntax');
    expect(() => setBusAlias(schematic, 'BAD NAME', ['X'])).toThrow('Invalid bus alias name');
  });

  test('bus entry joins a labelled wire to the bus member net', () => {
    let schematic = base();
    schematic = addWire(
      schematic,
      [
        [25.4, 25.4],
        [101.6, 25.4],
      ],
      { kind: 'bus' },
    ).schematic;
    schematic = placeLabel(schematic, { text: 'DATA[0..7]', x: 25.4, y: 25.4 }).schematic;
    // Wire from R1 pin area up to a bus entry stub, labelled DATA3.
    schematic = addWire(schematic, [
      [50.8, 46.99],
      [50.8, 30.48],
      [53.34, 30.48],
    ]).schematic;
    schematic = placeLabel(schematic, { text: 'DATA3', x: 50.8, y: 35.56 }).schematic;
    const entry = addBusEntry(schematic, [53.34, 30.48], { dx: 2.54, dy: -5.08 });
    expect(entry.onBus).toBe(true);
    schematic = entry.schematic;
    const nets = compileNets(schematic);
    const data3 = nets.find((net) => net.name === 'DATA3');
    expect(data3?.pins.some((pin) => pin.reference === 'R1')).toBe(true);
    expect(nets.some((net) => net.name === 'DATA0')).toBe(true);
    expect(busMembersAt(schematic, [76.2, 25.4])).toContain('DATA7');
  });

  test('same-name labels join and global naming wins precedence', () => {
    let schematic = base();
    schematic = addWire(schematic, [
      [50.8, 46.99],
      [50.8, 25.4],
    ]).schematic;
    schematic = placeLabel(schematic, { text: 'LOCAL', x: 50.8, y: 25.4 }).schematic;
    schematic = addWire(schematic, [
      [101.6, 25.4],
      [127, 25.4],
    ]).schematic;
    schematic = placeLabel(schematic, {
      text: 'GLOBAL_NET',
      x: 101.6,
      y: 25.4,
      kind: 'global_label',
      shape: 'output',
    }).schematic;
    schematic = placeLabel(schematic, { text: 'LOCAL', x: 127, y: 25.4 }).schematic;
    const nets = compileNets(schematic);
    const joined = nets.find((net) => net.labels.includes('LOCAL'));
    expect(joined?.name).toBe('GLOBAL_NET');
    expect(joined?.pins.some((pin) => pin.reference === 'R1')).toBe(true);
  });

  test('drag segment/endpoint, break, delete segment vs chain', () => {
    let schematic = addWire(base(), [
      [0, 0],
      [25.4, 0],
      [25.4, 25.4],
    ]).schematic;
    const uuid = schematic.wires[0]?.uuid as string;
    schematic = dragWireSegment(schematic, uuid, 0, [0, 2.54]);
    expect(schematic.wires[0]?.points[0]).toEqual([0, 2.54]);
    schematic = dragWireEndpoint(schematic, uuid, 'end', [50.8, 25.4]);
    expect(schematic.wires[0]?.points.at(-1)).toEqual([50.8, 25.4]);
    const broken = breakWireAt(schematic, uuid, [12.7, 2.54]);
    expect(broken.wires).toHaveLength(2);
    expect(broken.schematic.wires).toHaveLength(2);
    const segmentDeleted = deleteWireSegment(broken.schematic, broken.wires[1]?.uuid as string, 0);
    expect(segmentDeleted.wires.length).toBeLessThan(broken.schematic.wires.length + 1);
    const chain = deleteWireChain(broken.schematic, broken.wires[0]?.uuid as string);
    expect(chain.removed).toHaveLength(2);
    expect(chain.schematic.wires).toHaveLength(0);
    expect(() => breakWireAt(schematic, uuid, [99, 99])).toThrow('does not lie');
  });

  test('label autoplace rotates with wire direction and keeps properties', () => {
    let schematic = addWire(base(), [
      [25.4, 25.4],
      [25.4, 76.2],
    ]).schematic;
    const placed = placeLabel(schematic, {
      text: 'VERT',
      x: 25.4,
      y: 50.8,
      kind: 'hierarchical_label',
      shape: 'bidirectional',
      autoplace: true,
      bold: true,
      fontSize: 1.5,
      color: '#ff0000',
    });
    schematic = placed.schematic;
    expect(placed.label.angle).toBe(90);
    expect(placed.label.shape).toBe('bidirectional');
    expect(() => placeLabel(schematic, { text: 'BAD[', x: 0, y: 0 })).toThrow('Invalid label');
  });

  test('net colour assignment stamps wires and hover readout finds the net', () => {
    let schematic = base();
    schematic = addWire(schematic, [
      [50.8, 46.99],
      [50.8, 25.4],
    ]).schematic;
    schematic = placeLabel(schematic, { text: 'SIG', x: 50.8, y: 25.4 }).schematic;
    schematic = assignNetColor(schematic, 'SIG', '#00ff00', 0.5);
    expect(schematic.netColors.SIG).toBe('#00ff00');
    expect(schematic.wires[0]?.color).toBe('#00ff00');
    expect(schematic.wires[0]?.width).toBe(0.5);
    const readout = netAtPoint(schematic, [50.8, 35.56]);
    expect(readout?.name).toBe('SIG');
    expect(readout?.color).toBe('#00ff00');
    schematic = assignNetColor(schematic, 'SIG', null);
    expect(schematic.wires[0]?.color).toBeUndefined();
    expect(() => assignNetColor(schematic, 'NOPE', '#fff')).toThrow('Net not found');
  });

  test('bus, entry, alias and label shape round-trip through .kicad_sch', () => {
    let schematic = setBusAlias(base(), 'CTRL', ['CS', 'CLK']);
    schematic = addWire(
      schematic,
      [
        [25.4, 25.4],
        [101.6, 25.4],
      ],
      { kind: 'bus', color: '#0000ff', width: 0.6 },
    ).schematic;
    schematic = addBusEntry(schematic, [50.8, 30.48], { dx: 2.54, dy: -5.08 }).schematic;
    schematic = placeLabel(schematic, {
      text: 'OUT',
      x: 76.2,
      y: 25.4,
      kind: 'global_label',
      shape: 'tri_state',
      angle: 180,
      bold: true,
      italic: true,
      color: '#ff00ff',
      fontSize: 1.5,
    }).schematic;
    const text = serializeSchematic(schematic);
    expect(text).toContain('(bus');
    expect(text).toContain('(bus_entry');
    expect(text).toContain('(bus_alias "CTRL"');
    expect(text).toContain('(shape tri_state)');
    const parsed = parseSchematic(text);
    expect(parsed.wires[0]?.kind).toBe('bus');
    expect(parsed.wires[0]?.color).toBe('#0000ff');
    expect(parsed.wires[0]?.width).toBe(0.6);
    expect(parsed.busEntries).toHaveLength(1);
    expect(parsed.busAliases).toEqual([{ name: 'CTRL', members: ['CS', 'CLK'] }]);
    const label = parsed.labels.find((candidate) => candidate.text === 'OUT');
    expect(label?.shape).toBe('tri_state');
    expect(label?.angle).toBe(180);
    expect(label?.bold).toBe(true);
    expect(label?.italic).toBe(true);
    expect(label?.color).toBe('#ff00ff');
    expect(label?.fontSize).toBe(1.5);
  });
});
