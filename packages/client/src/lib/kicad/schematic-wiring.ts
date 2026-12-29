/**
 * Schematic wiring engine (slice 28): wire routing modes, endpoint
 * snapping, automatic T-join junctions, bus aliases/entries, label
 * placement, wire drag/break/delete and per-net colour assignment.
 * Pure functions over the schematic document; the panel and the
 * `kicad.schematicWiring.*` procedures share them.
 */
import {
  compileNets,
  expandBusMembers,
  isBusName,
  type LabelShape,
  newUuid,
  placedPins,
  type Schematic,
  type SchematicLabel,
  type Wire,
} from './schematic';

export type RouteMode = 'orthogonal' | 'diagonal45' | 'free';
export type Point = [number, number];

const EPS = 0.001;
const samePoint = (a: Point, b: Point) =>
  Math.abs(a[0] - b[0]) < EPS && Math.abs(a[1] - b[1]) < EPS;

/** Point list for a wire drawn from `from` to `to` in the given mode. */
export function routeWire(from: Point, to: Point, mode: RouteMode): Point[] {
  if (samePoint(from, to)) return [from];
  if (mode === 'free') return [from, to];
  if (mode === 'orthogonal') {
    if (from[0] === to[0] || from[1] === to[1]) return [from, to];
    return [from, [to[0], from[1]], to];
  }
  // 45°: diagonal leg covering the smaller delta, then straight.
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  if (dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy)) return [from, to];
  const diagonal = Math.min(Math.abs(dx), Math.abs(dy));
  const mid: Point = [from[0] + Math.sign(dx) * diagonal, from[1] + Math.sign(dy) * diagonal];
  return [from, mid, to];
}

export interface SnapTarget {
  point: Point;
  kind: 'pin' | 'wire-endpoint' | 'wire-segment' | 'label' | 'junction';
  label: string;
  distance: number;
}

function segmentProjection(point: Point, a: Point, b: Point): { point: Point; distance: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  const t =
    lengthSq === 0
      ? 0
      : Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / lengthSq));
  const projected: Point = [a[0] + t * dx, a[1] + t * dy];
  return {
    point: projected,
    distance: Math.hypot(point[0] - projected[0], point[1] - projected[1]),
  };
}

/** Nearest connection target within tolerance, pins first on ties. */
export function snapEndpoint(
  schematic: Schematic,
  point: Point,
  tolerance = 2.54,
): SnapTarget | null {
  const candidates: SnapTarget[] = [];
  const consider = (target: Point, kind: SnapTarget['kind'], label: string) => {
    const distance = Math.hypot(point[0] - target[0], point[1] - target[1]);
    if (distance <= tolerance) candidates.push({ point: target, kind, label, distance });
  };
  for (const placed of schematic.symbols) {
    for (const pin of placedPins(schematic, placed)) {
      consider([pin.x, pin.y], 'pin', `${placed.reference} pin ${pin.number}`);
    }
  }
  for (const wire of schematic.wires) {
    wire.points.forEach((wirePoint, index) => {
      if (index === 0 || index === wire.points.length - 1) {
        consider(
          wirePoint,
          'wire-endpoint',
          wire.kind === 'bus' ? 'Bus endpoint' : 'Wire endpoint',
        );
      }
      if (index > 0) {
        const projection = segmentProjection(point, wire.points[index - 1] as Point, wirePoint);
        if (projection.distance <= tolerance) {
          candidates.push({
            point: projection.point,
            kind: 'wire-segment',
            label: wire.kind === 'bus' ? 'Bus' : 'Wire',
            distance: projection.distance,
          });
        }
      }
    });
  }
  for (const label of schematic.labels)
    consider([label.x, label.y], 'label', `Label ${label.text}`);
  for (const junction of schematic.junctions)
    consider([junction.x, junction.y], 'junction', 'Junction');
  const priority = { pin: 0, junction: 1, label: 2, 'wire-endpoint': 3, 'wire-segment': 4 };
  candidates.sort((a, b) => a.distance - b.distance || priority[a.kind] - priority[b.kind]);
  return candidates[0] ?? null;
}

function pointOnSegment(point: Point, a: Point, b: Point): boolean {
  return segmentProjection(point, a, b).distance < EPS;
}

function isInterior(point: Point, a: Point, b: Point): boolean {
  return pointOnSegment(point, a, b) && !samePoint(point, a) && !samePoint(point, b);
}

export interface AddWireResult {
  schematic: Schematic;
  wire: Wire;
  junctionsAdded: Array<{ x: number; y: number }>;
}

/**
 * Insert a wire or bus. Endpoints landing in the interior of an
 * existing wire (T-join), and existing endpoints landing in the
 * interior of the new wire, gain junction dots automatically.
 */
export function addWire(
  schematic: Schematic,
  points: Point[],
  options: { kind?: 'wire' | 'bus'; color?: string; width?: number } = {},
): AddWireResult {
  const clean = points.filter(
    (point, index) => index === 0 || !samePoint(point, points[index - 1] as Point),
  );
  if (clean.length < 2) throw new Error('A wire needs at least two distinct points');
  const wire: Wire = {
    uuid: newUuid(),
    points: clean,
    ...(options.kind === 'bus' ? { kind: 'bus' as const } : {}),
    ...(options.color ? { color: options.color } : {}),
    ...(options.width ? { width: options.width } : {}),
  };
  const junctionsAdded: Array<{ x: number; y: number }> = [];
  const hasJunction = (point: Point) =>
    schematic.junctions.some((junction) => samePoint([junction.x, junction.y], point)) ||
    junctionsAdded.some((junction) => samePoint([junction.x, junction.y], point));
  const maybeJunction = (point: Point) => {
    if (!hasJunction(point)) junctionsAdded.push({ x: point[0], y: point[1] });
  };
  if (wire.kind !== 'bus') {
    for (const endpoint of [clean[0] as Point, clean[clean.length - 1] as Point]) {
      for (const existing of schematic.wires) {
        if (existing.kind === 'bus') continue;
        for (let i = 1; i < existing.points.length; i++) {
          if (isInterior(endpoint, existing.points[i - 1] as Point, existing.points[i] as Point)) {
            maybeJunction(endpoint);
          }
        }
      }
    }
    for (const existing of schematic.wires) {
      if (existing.kind === 'bus') continue;
      for (const endpoint of [
        existing.points[0] as Point,
        existing.points[existing.points.length - 1] as Point,
      ]) {
        for (let i = 1; i < clean.length; i++) {
          if (isInterior(endpoint, clean[i - 1] as Point, clean[i] as Point))
            maybeJunction(endpoint);
        }
      }
    }
  }
  return {
    wire,
    junctionsAdded,
    schematic: {
      ...schematic,
      wires: [...schematic.wires, wire],
      junctions: [
        ...schematic.junctions,
        ...junctionsAdded.map((junction) => ({ uuid: newUuid(), ...junction })),
      ],
    },
  };
}

/** Manual junction place/remove at a point. */
export function toggleJunction(
  schematic: Schematic,
  point: Point,
): { schematic: Schematic; placed: boolean } {
  const existing = schematic.junctions.find((junction) =>
    samePoint([junction.x, junction.y], point),
  );
  if (existing) {
    return {
      placed: false,
      schematic: {
        ...schematic,
        junctions: schematic.junctions.filter((junction) => junction.uuid !== existing.uuid),
      },
    };
  }
  return {
    placed: true,
    schematic: {
      ...schematic,
      junctions: [...schematic.junctions, { uuid: newUuid(), x: point[0], y: point[1] }],
    },
  };
}

/** No-connect flag place/remove; ERC treats flagged pins as intentional. */
export function toggleNoConnect(
  schematic: Schematic,
  point: Point,
): { schematic: Schematic; placed: boolean } {
  const existing = schematic.noConnects.find((nc) => samePoint([nc.x, nc.y], point));
  if (existing) {
    return {
      placed: false,
      schematic: {
        ...schematic,
        noConnects: schematic.noConnects.filter((nc) => nc.uuid !== existing.uuid),
      },
    };
  }
  return {
    placed: true,
    schematic: {
      ...schematic,
      noConnects: [...schematic.noConnects, { uuid: newUuid(), x: point[0], y: point[1] }],
    },
  };
}

export interface BusNameInfo {
  text: string;
  isBus: boolean;
  members: string[];
  error?: string;
}

/** Parse/validate a bus or net name against vector/group/alias syntax. */
export function busNameInfo(schematic: Schematic, text: string): BusNameInfo {
  const members = expandBusMembers(text, schematic.busAliases);
  if (!members) {
    return { text, isBus: false, members: [], error: `Invalid bus syntax: ${text}` };
  }
  return { text, isBus: isBusName(text, schematic.busAliases), members };
}

/** Create or replace a bus alias definition; empty members deletes it. */
export function setBusAlias(schematic: Schematic, name: string, members: string[]): Schematic {
  const cleanName = name.trim();
  if (!cleanName || /[\s[\]{}]/.test(cleanName)) throw new Error(`Invalid bus alias name: ${name}`);
  const cleanMembers = [...new Set(members.map((member) => member.trim()).filter(Boolean))];
  for (const member of cleanMembers) {
    if (!expandBusMembers(member, schematic.busAliases)) {
      throw new Error(`Invalid bus alias member: ${member}`);
    }
  }
  const rest = schematic.busAliases.filter((alias) => alias.name !== cleanName);
  return {
    ...schematic,
    busAliases: cleanMembers.length ? [...rest, { name: cleanName, members: cleanMembers }] : rest,
  };
}

/**
 * Diagonal bus entry stub from `point` toward the bus. The far end is
 * snapped onto the nearest bus segment within reach when one exists.
 */
export function addBusEntry(
  schematic: Schematic,
  point: Point,
  direction: { dx: number; dy: number } = { dx: 2.54, dy: 2.54 },
): { schematic: Schematic; entry: Schematic['busEntries'][number]; onBus: boolean } {
  let { dx, dy } = direction;
  if (dx === 0 && dy === 0) throw new Error('A bus entry needs a diagonal direction');
  const far: Point = [point[0] + dx, point[1] + dy];
  let onBus = false;
  for (const wire of schematic.wires) {
    if (wire.kind !== 'bus') continue;
    for (let i = 1; i < wire.points.length; i++) {
      const projection = segmentProjection(
        far,
        wire.points[i - 1] as Point,
        wire.points[i] as Point,
      );
      if (projection.distance <= 2.54) {
        dx = projection.point[0] - point[0];
        dy = projection.point[1] - point[1];
        onBus = true;
      }
    }
  }
  const entry = { uuid: newUuid(), x: point[0], y: point[1], dx, dy };
  return {
    entry,
    onBus,
    schematic: { ...schematic, busEntries: [...schematic.busEntries, entry] },
  };
}

/** Bus members carried by bus geometry under a point. */
export function busMembersAt(schematic: Schematic, point: Point): string[] {
  const members = new Set<string>();
  for (const label of schematic.labels) {
    if (!isBusName(label.text, schematic.busAliases)) continue;
    const onBus = schematic.wires.some(
      (wire) =>
        wire.kind === 'bus' &&
        wire.points.some(
          (wirePoint, index) =>
            index > 0 &&
            pointOnSegment([label.x, label.y], wire.points[index - 1] as Point, wirePoint) &&
            pointOnSegment(point, wire.points[index - 1] as Point, wirePoint),
        ),
    );
    if (onBus) {
      for (const member of expandBusMembers(label.text, schematic.busAliases) ?? []) {
        members.add(member);
      }
    }
  }
  return [...members];
}

function replaceWire(schematic: Schematic, wire: Wire): Schematic {
  return {
    ...schematic,
    wires: schematic.wires.map((candidate) => (candidate.uuid === wire.uuid ? wire : candidate)),
  };
}

function findWire(schematic: Schematic, uuid: string): Wire {
  const wire = schematic.wires.find((candidate) => candidate.uuid === uuid);
  if (!wire) throw new Error('Wire not found');
  return wire;
}

/** Move one segment of a wire by a delta, keeping its neighbours joined. */
export function dragWireSegment(
  schematic: Schematic,
  uuid: string,
  segmentIndex: number,
  delta: Point,
): Schematic {
  const wire = findWire(schematic, uuid);
  if (segmentIndex < 0 || segmentIndex >= wire.points.length - 1) {
    throw new Error('Wire segment not found');
  }
  const points = wire.points.map((point, index) =>
    index === segmentIndex || index === segmentIndex + 1
      ? ([point[0] + delta[0], point[1] + delta[1]] as Point)
      : point,
  );
  return replaceWire(schematic, { ...wire, points });
}

/** Move a wire endpoint (first or last point) to a new position. */
export function dragWireEndpoint(
  schematic: Schematic,
  uuid: string,
  end: 'start' | 'end',
  point: Point,
): Schematic {
  const wire = findWire(schematic, uuid);
  const points = wire.points.map((candidate, index) =>
    (end === 'start' && index === 0) || (end === 'end' && index === wire.points.length - 1)
      ? point
      : candidate,
  );
  return replaceWire(schematic, { ...wire, points });
}

/** Split a wire into two wires at a point lying on it. */
export function breakWireAt(
  schematic: Schematic,
  uuid: string,
  point: Point,
): { schematic: Schematic; wires: Wire[] } {
  const wire = findWire(schematic, uuid);
  for (let i = 1; i < wire.points.length; i++) {
    const a = wire.points[i - 1] as Point;
    const b = wire.points[i] as Point;
    if (!pointOnSegment(point, a, b)) continue;
    if (samePoint(point, a) || samePoint(point, b)) {
      throw new Error('Break point is already a wire vertex');
    }
    const first: Wire = { ...wire, points: [...wire.points.slice(0, i), point] };
    const second: Wire = { ...wire, uuid: newUuid(), points: [point, ...wire.points.slice(i)] };
    return {
      wires: [first, second],
      schematic: {
        ...schematic,
        wires: schematic.wires.flatMap((candidate) =>
          candidate.uuid === uuid ? [first, second] : [candidate],
        ),
      },
    };
  }
  throw new Error('Break point does not lie on the wire');
}

/** Delete one segment; the remainder stays as up to two wires. */
export function deleteWireSegment(
  schematic: Schematic,
  uuid: string,
  segmentIndex: number,
): Schematic {
  const wire = findWire(schematic, uuid);
  if (segmentIndex < 0 || segmentIndex >= wire.points.length - 1) {
    throw new Error('Wire segment not found');
  }
  const before = wire.points.slice(0, segmentIndex + 1);
  const after = wire.points.slice(segmentIndex + 1);
  const pieces: Wire[] = [];
  if (before.length >= 2) pieces.push({ ...wire, points: before });
  if (after.length >= 2) pieces.push({ ...wire, uuid: newUuid(), points: after });
  return {
    ...schematic,
    wires: schematic.wires.flatMap((candidate) => (candidate.uuid === uuid ? pieces : [candidate])),
  };
}

/** Delete a whole connected wire chain (touching endpoints/segments). */
export function deleteWireChain(
  schematic: Schematic,
  uuid: string,
): { schematic: Schematic; removed: string[] } {
  findWire(schematic, uuid);
  const removed = new Set<string>([uuid]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const wire of schematic.wires) {
      if (removed.has(wire.uuid)) continue;
      const touches = schematic.wires
        .filter((candidate) => removed.has(candidate.uuid))
        .some((chainWire) =>
          chainWire.points.some((chainPoint) =>
            wire.points.some(
              (point, index) =>
                samePoint(point, chainPoint) ||
                (index > 0 && pointOnSegment(chainPoint, wire.points[index - 1] as Point, point)),
            ),
          ),
        );
      if (touches) {
        removed.add(wire.uuid);
        grew = true;
      }
    }
  }
  return {
    removed: [...removed],
    schematic: { ...schematic, wires: schematic.wires.filter((wire) => !removed.has(wire.uuid)) },
  };
}

export interface PlaceLabelInput {
  text: string;
  x: number;
  y: number;
  kind?: SchematicLabel['kind'];
  shape?: LabelShape;
  angle?: number;
  justify?: SchematicLabel['justify'];
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  /** Rotate with the wire direction under the point when no angle given. */
  autoplace?: boolean;
}

/** Place a local/global/hierarchical label with text properties. */
export function placeLabel(
  schematic: Schematic,
  input: PlaceLabelInput,
): { schematic: Schematic; label: SchematicLabel } {
  const text = input.text.trim();
  if (!text) throw new Error('A label needs text');
  if (!expandBusMembers(text, schematic.busAliases)) {
    throw new Error(`Invalid label syntax: ${text}`);
  }
  let angle = input.angle;
  if (angle === undefined && input.autoplace) {
    for (const wire of schematic.wires) {
      for (let i = 1; i < wire.points.length; i++) {
        const a = wire.points[i - 1] as Point;
        const b = wire.points[i] as Point;
        if (pointOnSegment([input.x, input.y], a, b)) {
          angle = Math.round((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI);
        }
      }
    }
  }
  const label: SchematicLabel = {
    uuid: newUuid(),
    text,
    x: input.x,
    y: input.y,
    kind: input.kind ?? 'label',
    ...(input.shape ? { shape: input.shape } : {}),
    ...(angle ? { angle } : {}),
    ...(input.justify ? { justify: input.justify } : {}),
    ...(input.fontSize ? { fontSize: input.fontSize } : {}),
    ...(input.bold ? { bold: true } : {}),
    ...(input.italic ? { italic: true } : {}),
    ...(input.color ? { color: input.color } : {}),
  };
  return { label, schematic: { ...schematic, labels: [...schematic.labels, label] } };
}

/**
 * Assign (or clear) a highlight colour for a net. The assignment is
 * stored per net name and stamped onto the net's wire stroke colour,
 * so the `.kicad_sch` file carries it too. Width applies likewise.
 */
export function assignNetColor(
  schematic: Schematic,
  netName: string,
  color: string | null,
  width?: number,
): Schematic {
  const net = compileNets(schematic).find((candidate) => candidate.name === netName);
  if (!net) throw new Error(`Net not found: ${netName}`);
  const netColors = { ...schematic.netColors };
  if (color) netColors[netName] = color;
  else delete netColors[netName];
  const labelPoints = schematic.labels
    .filter((label) => net.labels.includes(label.text))
    .map((label): Point => [label.x, label.y]);
  const pinPoints: Point[] = [];
  for (const placed of schematic.symbols) {
    for (const pin of placedPins(schematic, placed)) {
      if (
        net.pins.some(
          (netPin) => netPin.reference === placed.reference && netPin.pin === pin.number,
        )
      ) {
        pinPoints.push([pin.x, pin.y]);
      }
    }
  }
  const anchors = [...labelPoints, ...pinPoints];
  const wires = schematic.wires.map((wire) => {
    if (wire.kind === 'bus') return wire;
    const onNet = anchors.some((anchor) =>
      wire.points.some(
        (point, index) =>
          index > 0 && pointOnSegment(anchor, wire.points[index - 1] as Point, point),
      ),
    );
    if (!onNet) return wire;
    const next = { ...wire };
    if (color) next.color = color;
    else delete next.color;
    if (width !== undefined) {
      if (width > 0) next.width = width;
      else delete next.width;
    }
    return next;
  });
  return { ...schematic, netColors, wires };
}

export interface NetAtPoint {
  name: string;
  pins: Array<{ reference: string; pin: string }>;
  labels: string[];
  wireUuids: string[];
  labelUuids: string[];
  color?: string;
}

/** Hover readout: the net under a wire, label or pin point. */
export function netAtPoint(schematic: Schematic, point: Point): NetAtPoint | null {
  const nets = compileNets(schematic);
  const wireUuids = schematic.wires
    .filter(
      (wire) =>
        wire.kind !== 'bus' &&
        wire.points.some(
          (wirePoint, index) =>
            index > 0 && pointOnSegment(point, wire.points[index - 1] as Point, wirePoint),
        ),
    )
    .map((wire) => wire.uuid);
  const label = schematic.labels.find((candidate) => samePoint([candidate.x, candidate.y], point));
  const pin = schematic.symbols
    .flatMap((placed) =>
      placedPins(schematic, placed).map((placedPin) => ({ placed, pin: placedPin })),
    )
    .find(({ pin: candidate }) => samePoint([candidate.x, candidate.y], point));
  const net =
    (label && nets.find((candidate) => candidate.labels.includes(label.text))) ||
    (pin &&
      nets.find((candidate) =>
        candidate.pins.some(
          (netPin) => netPin.reference === pin.placed.reference && netPin.pin === pin.pin.number,
        ),
      )) ||
    (wireUuids.length
      ? nets.find((candidate) =>
          schematic.labels.some(
            (candidateLabel) =>
              candidate.labels.includes(candidateLabel.text) &&
              schematic.wires.some(
                (wire) =>
                  wireUuids.includes(wire.uuid) &&
                  wire.points.some(
                    (wirePoint, index) =>
                      index > 0 &&
                      pointOnSegment(
                        [candidateLabel.x, candidateLabel.y],
                        wire.points[index - 1] as Point,
                        wirePoint,
                      ),
                  ),
              ),
          ),
        )
      : undefined);
  if (!net) return null;
  return {
    name: net.name,
    pins: net.pins,
    labels: net.labels,
    wireUuids,
    labelUuids: schematic.labels
      .filter((candidate) => net.labels.includes(candidate.text))
      .map((candidate) => candidate.uuid),
    ...(schematic.netColors[net.name] ? { color: schematic.netColors[net.name] } : {}),
  };
}
