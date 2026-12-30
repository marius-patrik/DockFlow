/**
 * Contact-set push-apart solving (Fusion parity §8,
 * .agents/notes/requirements/fusion360.md "Contact sets: components
 * collide and push during drag/motion"). Interference/clearance
 * detection already reports overlaps; this is the missing half:
 * given component bounds and the contact sets they belong to,
 * resolve penetration by pushing components apart, so a viewport
 * drag, a typed request and an agent call (cad.contactSets.solve,
 * auto-MCP) land on the same numbers. Units mm.
 *
 * Semantics, matching Fusion contact sets: only component pairs
 * that share an enabled contact set collide — components in no
 * common set pass through each other untouched. Bounds are
 * axis-aligned boxes (the same bounds interference detection
 * reports on); a penetrating pair separates along its minimum
 * overlap axis, split by inverse mass. Grounded components never
 * move; the dragged component is kinematic for the solve (it
 * pushes others and is not pushed back), so dragging into a
 * grounded component ends honestly unresolved with `blockedBy`
 * naming what stopped it instead of silently overlapping or
 * teleporting. Solving is deterministic Gauss-Seidel: pairs in
 * id order, iterated until no pair penetrates past `tolerance`
 * or `maxIterations` runs out, with residual penetration reported
 * per contact either way. Optional velocities get one impulse
 * pass over the contacts that engaged (restitution 0 = inelastic
 * stop, 1 = elastic bounce), weighted by the same inverse masses.
 * Degenerate input (duplicate ids, inverted or non-finite bounds,
 * non-positive mass, unknown set members) is refused by name in
 * `refused`, never silently dropped. Viewport drag wiring remains
 * panel work; this is the resolution it will call.
 */

export type ContactVec3 = [number, number, number];

export interface ContactBounds {
  min: ContactVec3;
  max: ContactVec3;
}

export interface ContactComponent {
  id: string;
  bounds: ContactBounds;
  /** Grounded/pinned: infinite mass, never moves. */
  grounded?: boolean | undefined;
  /** Relative mass for push splitting. Default 1. */
  mass?: number | undefined;
  /** Optional velocity, mm/s, for the impulse pass. Default zero. */
  velocity?: ContactVec3 | undefined;
}

export interface ContactSet {
  id: string;
  componentIds: string[];
  /** Disabled sets do not collide. Default true. */
  enabled?: boolean | undefined;
}

export interface ContactSolveInput {
  components: ContactComponent[];
  contactSets: ContactSet[];
  /** Drag applied before solving; the dragged component is kinematic. */
  drag?: { componentId: string; delta: ContactVec3 } | undefined;
  /** Penetration at or below this (mm) counts as touching. Default 0.001. */
  tolerance?: number | undefined;
  /** Gauss-Seidel iteration cap, 1..1024. Default 128. */
  maxIterations?: number | undefined;
  /** Velocity restitution 0..1 for the impulse pass. Default 0. */
  restitution?: number | undefined;
}

export interface ContactRefusal {
  id: string;
  reason: string;
}

export interface SolvedComponent {
  id: string;
  bounds: ContactBounds;
  /** Total movement from the input bounds, drag included, mm. */
  displacement: ContactVec3;
  /** Velocity after the impulse pass, mm/s. */
  velocity: ContactVec3;
}

export interface SolvedContact {
  aId: string;
  bId: string;
  /** Enabled sets that made this pair collide, sorted. */
  setIds: string[];
  /** Separation axis: the pair's minimum overlap axis. */
  axis: 'x' | 'y' | 'z';
  /** Unit normal pointing from a to b along `axis`. */
  normal: ContactVec3;
  /** Deepest penetration seen during the solve, mm. */
  penetration: number;
  /** Penetration left after the solve, mm (0 when separated/touching). */
  residualPenetration: number;
  resolved: boolean;
}

export interface ContactSolveResult {
  /** False only for invalid input as a whole (see `reason`). */
  ok: boolean;
  reason: string | null;
  /** True when every colliding pair ends within tolerance. */
  resolved: boolean;
  iterations: number;
  components: SolvedComponent[];
  /** Pairs that engaged (penetrated past tolerance) during the solve. */
  contacts: SolvedContact[];
  /** Degenerate components/sets, refused by name. */
  refused: ContactRefusal[];
  /** Disabled sets that were skipped. */
  skippedSetIds: string[];
  /** Grounded/kinematic components the drag could not get past. */
  blockedBy: string[];
}

const MAX_COMPONENTS = 1000;
const MAX_SETS = 100;
const AXES = ['x', 'y', 'z'] as const;

const round6 = (value: number) => Math.round(value * 1e6) / 1e6;
const roundVec = (v: ContactVec3): ContactVec3 => [round6(v[0]), round6(v[1]), round6(v[2])];
const isFiniteVec = (v: unknown): v is ContactVec3 =>
  Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));

interface Body {
  id: string;
  min: ContactVec3;
  max: ContactVec3;
  startMin: ContactVec3;
  velocity: ContactVec3;
  inverseMass: number;
}

interface Pair {
  a: Body;
  b: Body;
  setIds: string[];
  axis: number;
  sign: number;
  maxPenetration: number;
  engaged: boolean;
}

/** Overlap per axis; penetration exists only when every axis overlaps. */
function overlaps(a: Body, b: Body): ContactVec3 {
  return [
    Math.min(a.max[0], b.max[0]) - Math.max(a.min[0], b.min[0]),
    Math.min(a.max[1], b.max[1]) - Math.max(a.min[1], b.min[1]),
    Math.min(a.max[2], b.max[2]) - Math.max(a.min[2], b.min[2]),
  ];
}

function penetrationOf(a: Body, b: Body): { depth: number; axis: number; sign: number } {
  const overlap = overlaps(a, b);
  let axis = 0;
  for (let i = 1; i < 3; i++) {
    if ((overlap[i] as number) < (overlap[axis] as number)) axis = i;
  }
  const centreA = ((a.min[axis] as number) + (a.max[axis] as number)) / 2;
  const centreB = ((b.min[axis] as number) + (b.max[axis] as number)) / 2;
  return {
    depth: overlap[axis] as number,
    axis,
    sign: centreB >= centreA ? 1 : -1,
  };
}

const emptyResult = (reason: string): ContactSolveResult => ({
  ok: false,
  reason,
  resolved: false,
  iterations: 0,
  components: [],
  contacts: [],
  refused: [],
  skippedSetIds: [],
  blockedBy: [],
});

function parseComponents(
  components: ContactComponent[],
  refused: ContactRefusal[],
): Map<string, Body> {
  const bodies = new Map<string, Body>();
  for (const component of components) {
    const id = component?.id;
    if (typeof id !== 'string' || id.length === 0) {
      refused.push({ id: String(id), reason: 'component id must be a non-empty string' });
      continue;
    }
    if (bodies.has(id)) {
      refused.push({ id, reason: 'duplicate component id' });
      continue;
    }
    const { min, max } = component.bounds ?? {};
    if (!isFiniteVec(min) || !isFiniteVec(max)) {
      refused.push({ id, reason: 'bounds must be finite [x, y, z] min/max' });
      continue;
    }
    if (min.some((value, axis) => value > (max[axis] as number))) {
      refused.push({ id, reason: 'bounds min exceeds max (inverted box)' });
      continue;
    }
    const mass = component.mass ?? 1;
    if (!Number.isFinite(mass) || mass <= 0) {
      refused.push({ id, reason: 'mass must be a finite number > 0' });
      continue;
    }
    if (component.velocity !== undefined && !isFiniteVec(component.velocity)) {
      refused.push({ id, reason: 'velocity must be a finite [x, y, z]' });
      continue;
    }
    bodies.set(id, {
      id,
      min: [...min] as ContactVec3,
      max: [...max] as ContactVec3,
      startMin: [...min] as ContactVec3,
      velocity: component.velocity ? ([...component.velocity] as ContactVec3) : [0, 0, 0],
      inverseMass: component.grounded ? 0 : 1 / mass,
    });
  }
  return bodies;
}

function buildPairs(
  contactSets: ContactSet[],
  bodies: Map<string, Body>,
  refused: ContactRefusal[],
  skippedSetIds: string[],
): Pair[] {
  const pairMap = new Map<string, Pair>();
  const seenSetIds = new Set<string>();
  for (const set of contactSets) {
    const id = set?.id;
    if (typeof id !== 'string' || id.length === 0) {
      refused.push({ id: String(id), reason: 'contact set id must be a non-empty string' });
      continue;
    }
    if (seenSetIds.has(id)) {
      refused.push({ id, reason: 'duplicate contact set id' });
      continue;
    }
    seenSetIds.add(id);
    if (set.enabled === false) {
      skippedSetIds.push(id);
      continue;
    }
    const members: Body[] = [];
    const memberIds = new Set<string>();
    for (const componentId of set.componentIds ?? []) {
      if (memberIds.has(componentId)) continue;
      memberIds.add(componentId);
      const body = bodies.get(componentId);
      if (!body) {
        refused.push({ id, reason: `unknown component ${componentId} in contact set` });
        continue;
      }
      members.push(body);
    }
    if (members.length < 2) {
      refused.push({ id, reason: 'contact set needs at least two usable components' });
      continue;
    }
    members.sort((x, y) => x.id.localeCompare(y.id));
    for (let i = 0; i < members.length; i++) {
      for (let j = i + 1; j < members.length; j++) {
        const a = members[i] as Body;
        const b = members[j] as Body;
        const key = `${a.id}\0${b.id}`;
        const existing = pairMap.get(key);
        if (existing) {
          existing.setIds.push(id);
        } else {
          pairMap.set(key, {
            a,
            b,
            setIds: [id],
            axis: 0,
            sign: 1,
            maxPenetration: 0,
            engaged: false,
          });
        }
      }
    }
  }
  const pairs = [...pairMap.values()].sort(
    (x, y) => x.a.id.localeCompare(y.a.id) || x.b.id.localeCompare(y.b.id),
  );
  for (const pair of pairs) pair.setIds.sort();
  return pairs;
}

function iteratePairs(pairs: Pair[], tolerance: number, maxIterations: number): number {
  // Work budget: a huge set cannot turn the iteration cap into an
  // unbounded pair-check loop; hitting it ends unresolved, honestly.
  const iterationCap =
    pairs.length === 0
      ? maxIterations
      : Math.min(maxIterations, Math.max(1, Math.floor(2_000_000 / pairs.length)));
  let iterations = 0;
  for (let iteration = 0; iteration < iterationCap; iteration++) {
    iterations = iteration + 1;
    let corrected = false;
    for (const pair of pairs) {
      const { depth, axis, sign } = penetrationOf(pair.a, pair.b);
      if (depth <= tolerance) continue;
      pair.engaged = true;
      pair.axis = axis;
      pair.sign = sign;
      pair.maxPenetration = Math.max(pair.maxPenetration, depth);
      const totalInverse = pair.a.inverseMass + pair.b.inverseMass;
      if (totalInverse === 0) continue;
      const moveA = (depth * pair.a.inverseMass) / totalInverse;
      const moveB = (depth * pair.b.inverseMass) / totalInverse;
      pair.a.min[axis] = (pair.a.min[axis] as number) - sign * moveA;
      pair.a.max[axis] = (pair.a.max[axis] as number) - sign * moveA;
      pair.b.min[axis] = (pair.b.min[axis] as number) + sign * moveB;
      pair.b.max[axis] = (pair.b.max[axis] as number) + sign * moveB;
      corrected = true;
    }
    if (!corrected) break;
  }

  return iterations;
}

function impulsePass(pairs: Pair[], restitution: number): void {
  // One impulse pass over engaged contacts: cancel (or reflect, by
  // restitution) the approaching normal velocity, inverse-mass split.
  for (const pair of pairs) {
    if (!pair.engaged) continue;
    const totalInverse = pair.a.inverseMass + pair.b.inverseMass;
    if (totalInverse === 0) continue;
    const axis = pair.axis;
    const relative =
      ((pair.b.velocity[axis] as number) - (pair.a.velocity[axis] as number)) * pair.sign;
    if (relative >= 0) continue;
    const impulse = (-(1 + restitution) * relative) / totalInverse;
    pair.a.velocity[axis] =
      (pair.a.velocity[axis] as number) - pair.sign * impulse * pair.a.inverseMass;
    pair.b.velocity[axis] =
      (pair.b.velocity[axis] as number) + pair.sign * impulse * pair.b.inverseMass;
  }
}

function validateInput(
  input: ContactSolveInput,
  tolerance: number,
  maxIterations: number,
  restitution: number,
): string | null {
  if (!Number.isFinite(tolerance) || tolerance < 0) {
    return 'tolerance must be a finite number >= 0';
  }
  if (!Number.isInteger(maxIterations) || maxIterations < 1 || maxIterations > 1024) {
    return 'maxIterations must be an integer in 1..1024';
  }
  if (!Number.isFinite(restitution) || restitution < 0 || restitution > 1) {
    return 'restitution must be in 0..1';
  }
  if (!Array.isArray(input.components) || input.components.length === 0) {
    return 'at least one component is required';
  }
  if (input.components.length > MAX_COMPONENTS) {
    return `at most ${MAX_COMPONENTS} components per solve`;
  }
  if (!Array.isArray(input.contactSets) || input.contactSets.length > MAX_SETS) {
    return `contactSets must be an array of at most ${MAX_SETS} sets`;
  }
  if (input.drag && !isFiniteVec(input.drag.delta)) {
    return 'drag delta must be a finite [x, y, z]';
  }
  return null;
}

function collectContacts(
  pairs: Pair[],
  tolerance: number,
  dragged: Body | undefined,
): { contacts: SolvedContact[]; blockedBy: string[]; resolved: boolean } {
  const contacts: SolvedContact[] = [];
  const blockedBy: string[] = [];
  let resolved = true;
  for (const pair of pairs) {
    const residual = Math.max(0, penetrationOf(pair.a, pair.b).depth);
    const pairResolved = residual <= tolerance + 1e-9;
    if (!pairResolved) {
      resolved = false;
      if (dragged && (pair.a === dragged || pair.b === dragged)) {
        blockedBy.push(pair.a === dragged ? pair.b.id : pair.a.id);
      }
    }
    if (!pair.engaged && residual <= tolerance) continue;
    const normal: ContactVec3 = [0, 0, 0];
    normal[pair.axis] = pair.sign;
    contacts.push({
      aId: pair.a.id,
      bId: pair.b.id,
      setIds: pair.setIds,
      axis: AXES[pair.axis] as 'x' | 'y' | 'z',
      normal,
      penetration: round6(Math.max(pair.maxPenetration, residual)),
      residualPenetration: round6(residual),
      resolved: pairResolved,
    });
  }
  return { contacts, blockedBy: [...new Set(blockedBy)].sort(), resolved };
}

export function solveContactSets(input: ContactSolveInput): ContactSolveResult {
  const tolerance = input.tolerance ?? 0.001;
  const maxIterations = input.maxIterations ?? 128;
  const restitution = input.restitution ?? 0;
  const invalid = validateInput(input, tolerance, maxIterations, restitution);
  if (invalid) return emptyResult(invalid);

  const refused: ContactRefusal[] = [];
  const bodies = parseComponents(input.components, refused);
  if (bodies.size === 0) {
    return { ...emptyResult('no usable components'), refused };
  }

  const dragged = input.drag ? bodies.get(input.drag.componentId) : undefined;
  if (input.drag && !dragged) {
    return {
      ...emptyResult(`drag component ${input.drag.componentId} is unknown or refused`),
      refused,
    };
  }
  if (dragged && input.drag) {
    // Kinematic for the solve: it pushes, it is not pushed back.
    dragged.inverseMass = 0;
    for (let axis = 0; axis < 3; axis++) {
      const delta = input.drag.delta[axis] as number;
      dragged.min[axis] = (dragged.min[axis] as number) + delta;
      dragged.max[axis] = (dragged.max[axis] as number) + delta;
    }
  }

  const skippedSetIds: string[] = [];
  const pairs = buildPairs(input.contactSets, bodies, refused, skippedSetIds);
  const iterations = iteratePairs(pairs, tolerance, maxIterations);
  impulsePass(pairs, restitution);
  const { contacts, blockedBy, resolved } = collectContacts(pairs, tolerance, dragged);

  return {
    ok: true,
    reason: null,
    resolved,
    iterations,
    components: [...bodies.values()]
      .sort((x, y) => x.id.localeCompare(y.id))
      .map((body) => ({
        id: body.id,
        bounds: { min: roundVec(body.min), max: roundVec(body.max) },
        displacement: roundVec([
          body.min[0] - body.startMin[0],
          body.min[1] - body.startMin[1],
          body.min[2] - body.startMin[2],
        ]),
        velocity: roundVec(body.velocity),
      })),
    contacts,
    refused,
    skippedSetIds,
    blockedBy,
  };
}
