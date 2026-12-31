import { expandBusMembers } from '@dockflow/lib/pcb/schematic/expand-bus-members';
import { isBusName } from '@dockflow/lib/pcb/schematic/is-bus-name';
import { placedPins } from '@dockflow/lib/pcb/schematic/placed-pins';
import type { Net, Schematic } from '@dockflow/lib/pcb/schematic/schematic-types';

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
