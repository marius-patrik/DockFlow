/** Part 2 of 2 — split from ../schematic.ts; entry re-exports all parts. */
import { graphicToSexpr, pageSetupToSexpr } from '../schematic-graphics';
import { atom, formatNumber, list, type SList, serializeSexpr, str } from '../sexpr';
import { type SymbolDef, symbolDefToSexpr } from '../symbol-library';
import type { Net, Schematic } from './part-01';
import {
  defaultErcSettings,
  expandBusMembers,
  isBusName,
  placedPins,
  symbolDefFor,
} from './part-01';

/** Connectivity compiler: pins + wire endpoints + junctions + labels → nets. */
export function compileNets(schematic: Schematic): Net[] {
  const key = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    let rootId = id;
    while (parent.get(rootId) && parent.get(rootId) !== rootId)
      rootId = parent.get(rootId) as string;
    parent.set(id, rootId);
    return rootId;
  };
  const union = (a: string, b: string) => {
    if (!parent.has(a)) parent.set(a, a);
    if (!parent.has(b)) parent.set(b, b);
    parent.set(find(a), find(b));
  };
  // Ordinary wires join their points; points lying on a wire segment
  // join too. Bus geometry carries named members and never joins pins.
  const ordinaryWires = schematic.wires.filter((wire) => wire.kind !== 'bus');
  const wirePoints: Array<[number, number]> = [];
  for (const wire of ordinaryWires) {
    for (let i = 0; i < wire.points.length; i++) {
      const point = wire.points[i] as [number, number];
      wirePoints.push(point);
      if (i > 0) {
        const prev = wire.points[i - 1] as [number, number];
        union(key(prev[0], prev[1]), key(point[0], point[1]));
      }
    }
  }
  const onSegment = (
    px: number,
    py: number,
    [ax, ay]: [number, number],
    [bx, by]: [number, number],
  ) => {
    const cross = (px - ax) * (by - ay) - (py - ay) * (bx - ax);
    if (Math.abs(cross) > 0.001) return false;
    return (
      px >= Math.min(ax, bx) - 0.001 &&
      px <= Math.max(ax, bx) + 0.001 &&
      py >= Math.min(ay, by) - 0.001 &&
      py <= Math.max(ay, by) + 0.001
    );
  };
  const joinPoint = (x: number, y: number) => {
    const id = key(x, y);
    if (!parent.has(id)) parent.set(id, id);
    for (const wire of ordinaryWires) {
      for (let i = 1; i < wire.points.length; i++) {
        if (
          onSegment(
            x,
            y,
            wire.points[i - 1] as [number, number],
            wire.points[i] as [number, number],
          )
        ) {
          union(id, key(...(wire.points[i] as [number, number])));
        }
      }
    }
    return find(id);
  };
  for (const junction of schematic.junctions) joinPoint(junction.x, junction.y);
  const pinNets = new Map<string, Net>();
  const netFor = (rootId: string): Net => {
    let net = pinNets.get(rootId);
    if (!net) {
      net = { name: '', pins: [], labels: [] };
      pinNets.set(rootId, net);
    }
    return net;
  };
  for (const placed of schematic.symbols) {
    for (const pin of placedPins(schematic, placed)) {
      netFor(joinPoint(pin.x, pin.y)).pins.push({ reference: placed.reference, pin: pin.number });
    }
  }
  // Labels: same-name labels join (local within the sheet, global
  // everywhere, hierarchical by name until sheet pins land). Bus-syntax
  // labels name bus members instead of joining wire geometry.
  const labelPriority = {
    global_label: 0,
    hierarchical_label: 1,
    label: 2,
    netclass_flag: 3,
  } as const;
  const namedRoots = new Map<string, { root: string; priority: number }>();
  const busLabelMembers = new Map<string, string[]>();
  for (const label of schematic.labels) {
    if (label.kind === 'netclass_flag') {
      const net = netFor(joinPoint(label.x, label.y));
      net.directiveUuids = [...(net.directiveUuids ?? []), label.uuid];
      continue;
    }
    if (isBusName(label.text, schematic.busAliases)) {
      busLabelMembers.set(label.text, expandBusMembers(label.text, schematic.busAliases) ?? []);
      continue;
    }
    const root = joinPoint(label.x, label.y);
    const existing = namedRoots.get(label.text);
    if (existing) union(root, existing.root);
    if (!existing || labelPriority[label.kind] < existing.priority) {
      namedRoots.set(label.text, { root: find(root), priority: labelPriority[label.kind] });
    }
    netFor(find(root)).labels.push(label.text);
  }
  // Bus entries: a wire reaching a bus through a diagonal stub joins
  // the member net named by its label; members are shared across every
  // bus segment carrying the same bus label.
  const busWires = schematic.wires.filter((wire) => wire.kind === 'bus');
  const onBus = (x: number, y: number) =>
    busWires.some((wire) =>
      wire.points.some(
        (point, index) =>
          index > 0 && onSegment(x, y, wire.points[index - 1] as [number, number], point),
      ),
    );
  const memberRoots = new Map<string, string>();
  for (const members of busLabelMembers.values()) {
    for (const member of members) {
      if (!memberRoots.has(member)) memberRoots.set(member, `bus:${member}`);
      const named = namedRoots.get(member);
      if (named) union(memberRoots.get(member) as string, named.root);
    }
  }
  for (const entry of schematic.busEntries) {
    const ends: Array<[number, number]> = [
      [entry.x, entry.y],
      [entry.x + entry.dx, entry.y + entry.dy],
    ];
    if (!ends.some(([x, y]) => onBus(x, y))) continue;
    for (const [x, y] of ends) {
      const root = joinPoint(x, y);
      const labelsHere = schematic.labels.filter(
        (label) =>
          !isBusName(label.text, schematic.busAliases) &&
          find(joinPoint(label.x, label.y)) === find(root),
      );
      for (const label of labelsHere) {
        const memberRoot = memberRoots.get(label.text);
        if (memberRoot) union(root, memberRoot);
      }
    }
  }
  // Member nets with no wire label still exist as named nets.
  for (const [member, root] of memberRoots) {
    const net = netFor(find(root));
    if (!net.labels.includes(member)) net.labels.push(member);
  }
  // Sheet pins are connection points named by the pin (hierarchical).
  for (const sheet of schematic.sheets) {
    for (const pin of sheet.pins) {
      const root = joinPoint(pin.x, pin.y);
      const existing = namedRoots.get(pin.name);
      if (existing) union(root, existing.root);
      if (!existing || 1 < existing.priority) {
        namedRoots.set(pin.name, { root: find(root), priority: 1 });
      }
      const net = netFor(find(root));
      if (!net.labels.includes(pin.name)) net.labels.push(pin.name);
    }
  }
  // Power symbols name their net (lowest naming precedence).
  for (const placed of schematic.symbols) {
    if (!placed.libId.startsWith('power:') || placed.libId === 'power:PWR_FLAG') continue;
    for (const pin of placedPins(schematic, placed)) {
      netFor(joinPoint(pin.x, pin.y)).labels.push(placed.value || placed.libId.slice(6));
    }
  }
  // Roots may have merged after nets were created; fold by final root.
  const folded = new Map<string, Net>();
  for (const [root, net] of pinNets) {
    const finalRoot = find(root);
    const target = folded.get(finalRoot) ?? { name: '', pins: [], labels: [] };
    target.pins.push(...net.pins);
    for (const label of net.labels) if (!target.labels.includes(label)) target.labels.push(label);
    for (const uuid of net.directiveUuids ?? [])
      target.directiveUuids = [...new Set([...(target.directiveUuids ?? []), uuid])];
    folded.set(finalRoot, target);
  }
  const priorityOf = (name: string) => namedRoots.get(name)?.priority ?? 3;
  let unnamed = 0;
  return [...folded.values()]
    .filter((net) => net.pins.length > 0 || net.labels.length > 0)
    .map((net) => ({
      ...net,
      labels: [...net.labels].sort((a, b) => priorityOf(a) - priorityOf(b)),
      name:
        [...net.labels].sort((a, b) => priorityOf(a) - priorityOf(b))[0] ?? `Net-(${++unnamed})`,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export interface ErcMarker {
  severity: 'error' | 'warning';
  rule: string;
  message: string;
  reference?: string | undefined;
  /** Click-to-locate target (slice 30). */
  x?: number | undefined;
  y?: number | undefined;
  uuid?: string | undefined;
  sheetPath?: string | undefined;
  sheetName?: string | undefined;
}

/**
 * References used by more than one package. Units of one multi-unit
 * package share a reference legitimately (U1A/U1B); the same unit twice,
 * or one reference across different library symbols, is a duplicate.
 */
export function duplicateReferences(schematic: Schematic): string[] {
  const byReference = new Map<string, { libIds: Set<string>; units: Map<number, number> }>();
  for (const placed of schematic.symbols) {
    if (placed.reference.startsWith('#')) continue;
    let entry = byReference.get(placed.reference);
    if (!entry) {
      entry = { libIds: new Set(), units: new Map() };
      byReference.set(placed.reference, entry);
    }
    entry.libIds.add(placed.libId);
    const unit = placed.unit ?? 1;
    entry.units.set(unit, (entry.units.get(unit) ?? 0) + 1);
  }
  return [...byReference.entries()]
    .filter(([, entry]) => entry.libIds.size > 1 || [...entry.units.values()].some((n) => n > 1))
    .map(([reference]) => reference);
}

/** Basic ERC: duplicate references, unconnected pins, single-pin nets. */
export function runErc(schematic: Schematic): ErcMarker[] {
  const markers: ErcMarker[] = [];
  for (const reference of duplicateReferences(schematic)) {
    markers.push({
      severity: 'error',
      rule: 'duplicate_reference',
      reference,
      message: `Reference ${reference} is used more than once`,
    });
  }
  const noConnectKeys = new Set(
    schematic.noConnects.map((nc) => `${Math.round(nc.x * 1000)},${Math.round(nc.y * 1000)}`),
  );
  for (const net of compileNets(schematic)) {
    if (net.pins.length === 1 && net.labels.length === 0) {
      const only = net.pins[0] as { reference: string; pin: string };
      markers.push({
        severity: 'warning',
        rule: 'unconnected_pin',
        reference: only.reference,
        message: `Pin ${only.pin} of ${only.reference} is not connected`,
      });
    }
  }
  for (const placed of schematic.symbols) {
    for (const pin of placedPins(schematic, placed)) {
      if (noConnectKeys.has(`${Math.round(pin.x * 1000)},${Math.round(pin.y * 1000)}`)) continue;
      if (pin.electricalType === 'power_in' && !placed.libId.startsWith('power:')) {
        const net = compileNets(schematic).find((candidate) =>
          candidate.pins.some((p) => p.reference === placed.reference && p.pin === pin.number),
        );
        const drivenByFlag =
          net &&
          schematic.symbols.some(
            (candidate) =>
              candidate.libId === 'power:PWR_FLAG' &&
              net.pins.some((p) => p.reference === candidate.reference),
          );
        if (net && net.labels.length === 0 && !drivenByFlag) {
          markers.push({
            severity: 'error',
            rule: 'power_pin_not_driven',
            reference: placed.reference,
            message: `Power pin ${pin.name} of ${placed.reference} is not driven by a power net`,
          });
        }
      }
    }
  }
  return markers;
}

export function colorNode(hex: string): SList {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return list(
    atom('color'),
    atom((value >> 16) & 255),
    atom((value >> 8) & 255),
    atom(value & 255),
    atom(1),
  );
}

export function serializeSchematic(schematic: Schematic): string {
  const usedLibIds = new Set(schematic.symbols.map((symbol) => symbol.libId));
  const embedded = [...usedLibIds]
    .map((libId) => symbolDefFor(schematic, libId))
    .filter((def): def is SymbolDef => Boolean(def));
  const property = (key: string, value: string, x: number, y: number, visible = true) =>
    list(
      atom('property'),
      str(key),
      str(value),
      list(atom('at'), atom(formatNumber(x)), atom(formatNumber(y)), atom(0)),
      list(
        atom('effects'),
        list(atom('font'), list(atom('size'), atom('1.27'), atom('1.27'))),
        ...(visible ? [] : [list(atom('hide'), atom('yes'))]),
      ),
    );
  const root = list(
    atom('kicad_sch'),
    list(atom('version'), atom(20231120)),
    list(atom('generator'), str('dockflow')),
    list(atom('generator_version'), str('9.0')),
    list(atom('uuid'), str(schematic.uuid)),
    ...pageSetupToSexpr({ ...schematic.pageSetup, paper: schematic.paper }),
    ...(JSON.stringify(schematic.ercSettings) !== JSON.stringify(defaultErcSettings())
      ? [list(atom('dockflow_erc_settings'), str(JSON.stringify(schematic.ercSettings)))]
      : []),
    list(atom('lib_symbols'), ...embedded.map(symbolDefToSexpr)),
    ...schematic.symbols.map((placed) =>
      list(
        atom('symbol'),
        list(atom('lib_id'), str(placed.libId)),
        list(
          atom('at'),
          atom(formatNumber(placed.x)),
          atom(formatNumber(placed.y)),
          atom(placed.angle),
        ),
        ...(placed.mirror ? [list(atom('mirror'), atom(placed.mirror))] : []),
        list(atom('unit'), atom(placed.unit ?? 1)),
        list(atom('convert'), atom(placed.bodyStyle ?? 1)),
        list(atom('exclude_from_sim'), atom(placed.excludeFromSim ? 'yes' : 'no')),
        list(atom('in_bom'), atom(placed.inBom === false ? 'no' : 'yes')),
        list(atom('on_board'), atom(placed.onBoard === false ? 'no' : 'yes')),
        list(atom('dnp'), atom(placed.dnp ? 'yes' : 'no')),
        list(atom('uuid'), str(placed.uuid)),
        ...(placed.pinSwaps && Object.keys(placed.pinSwaps).length
          ? [
              list(
                atom('dockflow_pin_swaps'),
                str(
                  Object.entries(placed.pinSwaps)
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([from, to]) => `${from}=${to}`)
                    .join(','),
                ),
              ),
            ]
          : []),
        property('Reference', placed.reference, placed.x + 2.54, placed.y - 2.54),
        property('Value', placed.value, placed.x + 2.54, placed.y + 2.54),
        property('Footprint', placed.footprint, placed.x, placed.y, false),
        property('Datasheet', placed.datasheet ?? '~', placed.x, placed.y, false),
        ...(placed.fields ?? []).map((field) =>
          property(field.name, field.value, placed.x, placed.y, field.visible),
        ),
        list(
          atom('instances'),
          list(
            atom('project'),
            str('dockflow'),
            list(
              atom('path'),
              str(`/${schematic.uuid}`),
              list(atom('reference'), str(placed.reference)),
              list(atom('unit'), atom(placed.unit ?? 1)),
              list(atom('convert'), atom(placed.bodyStyle ?? 1)),
            ),
          ),
        ),
      ),
    ),
    ...schematic.busAliases.map((alias) =>
      list(atom('bus_alias'), str(alias.name), list(atom('members'), ...alias.members.map(str))),
    ),
    ...schematic.wires.map((wire) =>
      list(
        atom(wire.kind === 'bus' ? 'bus' : 'wire'),
        list(
          atom('pts'),
          ...wire.points.map(([x, y]) =>
            list(atom('xy'), atom(formatNumber(x)), atom(formatNumber(y))),
          ),
        ),
        list(
          atom('stroke'),
          list(atom('width'), atom(formatNumber(wire.width ?? 0))),
          list(atom('type'), atom('default')),
          ...(wire.color ? [colorNode(wire.color)] : []),
        ),
        list(atom('uuid'), str(wire.uuid)),
      ),
    ),
    ...schematic.busEntries.map((entry) =>
      list(
        atom('bus_entry'),
        list(atom('at'), atom(formatNumber(entry.x)), atom(formatNumber(entry.y))),
        list(atom('size'), atom(formatNumber(entry.dx)), atom(formatNumber(entry.dy))),
        list(atom('stroke'), list(atom('width'), atom(0)), list(atom('type'), atom('default'))),
        list(atom('uuid'), str(entry.uuid)),
      ),
    ),
    ...schematic.junctions.map((junction) =>
      list(
        atom('junction'),
        list(atom('at'), atom(formatNumber(junction.x)), atom(formatNumber(junction.y))),
        list(atom('diameter'), atom(0)),
        list(atom('color'), atom(0), atom(0), atom(0), atom(0)),
        list(atom('uuid'), str(junction.uuid)),
      ),
    ),
    ...schematic.noConnects.map((nc) =>
      list(
        atom('no_connect'),
        list(atom('at'), atom(formatNumber(nc.x)), atom(formatNumber(nc.y))),
        list(atom('uuid'), str(nc.uuid)),
      ),
    ),
    ...schematic.labels.map((label) =>
      list(
        atom(label.kind),
        str(label.kind === 'netclass_flag' ? (label.netClass ?? label.text) : label.text),
        ...(label.kind === 'netclass_flag'
          ? [list(atom('length'), atom('2.54')), list(atom('shape'), atom('round'))]
          : []),
        ...(label.shape ? [list(atom('shape'), atom(label.shape))] : []),
        list(
          atom('at'),
          atom(formatNumber(label.x)),
          atom(formatNumber(label.y)),
          atom(label.angle ?? 0),
        ),
        list(
          atom('effects'),
          list(
            atom('font'),
            list(
              atom('size'),
              atom(formatNumber(label.fontSize ?? 1.27)),
              atom(formatNumber(label.fontSize ?? 1.27)),
            ),
            ...(label.bold ? [list(atom('bold'), atom('yes'))] : []),
            ...(label.italic ? [list(atom('italic'), atom('yes'))] : []),
            ...(label.color ? [colorNode(label.color)] : []),
          ),
          list(atom('justify'), atom(label.justify ?? 'left'), atom('bottom')),
        ),
        list(atom('uuid'), str(label.uuid)),
        ...(label.kind === 'netclass_flag'
          ? [
              property('Netclass', label.netClass ?? label.text, label.x, label.y),
              ...(
                [
                  ['Clearance', label.ruleParams?.clearance],
                  ['Track_width', label.ruleParams?.trackWidth],
                  ['Via_diameter', label.ruleParams?.viaDiameter],
                  ['Via_drill', label.ruleParams?.viaDrill],
                  ['Diff_pair_width', label.ruleParams?.diffPairWidth],
                  ['Diff_pair_gap', label.ruleParams?.diffPairGap],
                ] as Array<[string, number | undefined]>
              )
                .filter((entry): entry is [string, number] => entry[1] !== undefined)
                .map(([key, value]) => property(key, `${formatNumber(value)}mm`, label.x, label.y)),
              ...(label.ruleParams?.priority !== undefined
                ? [property('Priority', String(label.ruleParams.priority), label.x, label.y)]
                : []),
            ]
          : []),
      ),
    ),
    ...schematic.sheets.map((sheet) =>
      list(
        atom('sheet'),
        list(atom('at'), atom(formatNumber(sheet.x)), atom(formatNumber(sheet.y))),
        list(atom('size'), atom(formatNumber(sheet.width)), atom(formatNumber(sheet.height))),
        list(atom('exclude_from_sim'), atom('no')),
        list(atom('in_bom'), atom('yes')),
        list(atom('on_board'), atom('yes')),
        list(atom('dnp'), atom('no')),
        list(atom('fields_autoplaced'), atom('yes')),
        list(
          atom('stroke'),
          list(atom('width'), atom('0.1524')),
          list(atom('type'), atom('solid')),
          list(atom('color'), atom(0), atom(0), atom(0), atom(0)),
        ),
        list(atom('fill'), list(atom('color'), atom(0), atom(0), atom(0), atom(0))),
        list(atom('uuid'), str(sheet.uuid)),
        property('Sheetname', sheet.name, sheet.x, sheet.y - 1.27),
        property('Sheetfile', sheet.file, sheet.x, sheet.y + sheet.height + 1.27),
        ...(sheet.fields ?? []).map((field) =>
          property(field.name, field.value, sheet.x, sheet.y, field.visible),
        ),
        ...sheet.pins.map((pin) =>
          list(
            atom('pin'),
            str(pin.name),
            atom(pin.shape),
            list(atom('at'), atom(formatNumber(pin.x)), atom(formatNumber(pin.y)), atom(180)),
            list(
              atom('effects'),
              list(atom('font'), list(atom('size'), atom('1.27'), atom('1.27'))),
              list(atom('justify'), atom('right')),
            ),
            list(atom('uuid'), str(pin.uuid)),
          ),
        ),
        list(
          atom('instances'),
          list(
            atom('project'),
            str('dockflow'),
            list(
              atom('path'),
              str(`/${schematic.uuid}`),
              list(atom('page'), str(sheet.page ?? '2')),
            ),
          ),
        ),
      ),
    ),
    ...schematic.graphics.map(graphicToSexpr),
    ...schematic.preserved,
    list(atom('sheet_instances'), list(atom('path'), str('/'), list(atom('page'), str('1')))),
    list(atom('embedded_fonts'), atom('no')),
  );
  return `${serializeSexpr(root)}\n`;
}

/** Next free reference for a prefix, e.g. R → R3. */
export function nextReference(schematic: Schematic, prefix: string): string {
  const used = new Set(schematic.symbols.map((symbol) => symbol.reference));
  let index = 1;
  while (used.has(`${prefix}${index}`)) index++;
  return `${prefix}${index}`;
}
