/**
 * PDN estimate per net (PLAN row 34, kicad.md §5 "Current-density /
 * voltage-drop estimate per net (PDN view)"): nodal analysis over the
 * net's routed copper. Track segments and via barrels become resistors
 * (width × stackup copper thickness, barrel annulus × layer span),
 * current is injected at an explicit source point and extracted at an
 * explicit sink point, and the solved node voltages give the real
 * per-segment currents — parallel paths share current instead of a
 * single shortest path carrying all of it. Pure functions; a net that
 * cannot support the estimate refuses by name (unknown net/layer,
 * source or sink off the net's copper, disconnected copper) instead of
 * guessing. Zone/pour copper is not modelled and is named as such.
 */
import type { BoardNet, Track, Via } from './board';
import type { BoardStackup } from './board-setup';
import { trackCurrentCapacity, viaProperties } from './calculators';

const RHO_CU = 1.68e-8; // ohm·m at 20 °C, same constant as calculators.ts
const ALPHA_CU = 0.00393;
const MAX_NODES = 600;

const positive = (name: string, value: number) => {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${name} must be > 0`);
  return value;
};

export interface PdnSegmentResult {
  kind: 'track' | 'via';
  uuid: string;
  layer: string;
  lengthMm: number;
  resistanceOhm: number;
  currentA: number;
  /** Current density in the copper cross-section, A/mm². */
  currentDensityAmm2: number;
  /** IPC-2221 capacity at the requested temperature rise. */
  capacityA: number;
  /** |current| / capacity; > 1 means the segment is undersized. */
  utilisation: number;
  voltageDropV: number;
}

export interface PdnNetEstimate {
  netId: number;
  netName: string;
  currentA: number;
  /** Source-to-sink voltage drop at the injected current. */
  voltageDropV: number;
  effectiveResistanceOhm: number;
  powerW: number;
  segments: PdnSegmentResult[];
  /** Highest-utilisation segment, or null when the net has no copper. */
  bottleneck: PdnSegmentResult | null;
  maxCurrentDensityAmm2: number;
  withinBudget: boolean | null;
  assumptions: string[];
}

interface Edge {
  a: string;
  b: string;
  conductance: number;
  segment: Omit<
    PdnSegmentResult,
    'currentA' | 'currentDensityAmm2' | 'utilisation' | 'voltageDropV'
  > & {
    crossSectionMm2: number;
  };
}

const nodeKey = (x: number, y: number, layer: string) => `${layer}@${x.toFixed(6)},${y.toFixed(6)}`;

/** Copper thickness (mm) and centre depth (mm from stackup top) per layer. */
function copperLayers(stackup: BoardStackup) {
  const layers = new Map<string, { thicknessMm: number; centreMm: number; external: boolean }>();
  const copperNames = stackup.entries.filter((e) => e.kind === 'copper').map((e) => e.name);
  let depth = 0;
  for (const entry of stackup.entries) {
    if (entry.kind === 'copper') {
      layers.set(entry.name, {
        thicknessMm: positive(`Stackup copper ${entry.name} thicknessMm`, entry.thicknessMm),
        centreMm: depth + entry.thicknessMm / 2,
        external: entry.name === copperNames[0] || entry.name === copperNames.at(-1),
      });
    }
    depth += entry.thicknessMm;
  }
  return layers;
}

/**
 * Nodal analysis: sink grounded, inject currentA at source, solve G·V = I
 * (Gauss-Jordan with partial pivoting) over the source's component.
 */
function solveVoltages(
  edges: Edge[],
  component: Set<string>,
  source: string,
  sink: string,
  currentA: number,
  netName: string,
): Map<string, number> {
  const unknowns = [...component].filter((key) => key !== sink);
  const index = new Map(unknowns.map((key, i) => [key, i]));
  const n = unknowns.length;
  const matrix = Array.from({ length: n }, () => new Array<number>(n + 1).fill(0));
  for (const edge of edges) {
    if (!component.has(edge.a) || !component.has(edge.b)) continue;
    const ia = index.get(edge.a);
    const ib = index.get(edge.b);
    if (ia !== undefined) {
      const row = matrix[ia] as number[];
      row[ia] = (row[ia] as number) + edge.conductance;
    }
    if (ib !== undefined) {
      const row = matrix[ib] as number[];
      row[ib] = (row[ib] as number) + edge.conductance;
    }
    if (ia !== undefined && ib !== undefined) {
      const rowA = matrix[ia] as number[];
      const rowB = matrix[ib] as number[];
      rowA[ib] = (rowA[ib] as number) - edge.conductance;
      rowB[ia] = (rowB[ia] as number) - edge.conductance;
    }
  }
  (matrix[index.get(source) as number] as number[])[n] = currentA;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++)
      if (
        Math.abs((matrix[row] as number[])[col] as number) >
        Math.abs((matrix[pivot] as number[])[col] as number)
      )
        pivot = row;
    const pivotRow = matrix[pivot] as number[];
    if (Math.abs(pivotRow[col] as number) < 1e-15)
      throw new RangeError(`Net ${netName} copper graph is singular; PDN estimate refused`);
    matrix[pivot] = matrix[col] as number[];
    matrix[col] = pivotRow;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = ((matrix[row] as number[])[col] as number) / (pivotRow[col] as number);
      if (factor === 0) continue;
      const targetRow = matrix[row] as number[];
      for (let k = col; k <= n; k++)
        targetRow[k] = (targetRow[k] as number) - factor * (pivotRow[k] as number);
    }
  }
  const voltage = new Map<string, number>([[sink, 0]]);
  unknowns.forEach((key, i) => {
    const row = matrix[i] as number[];
    voltage.set(key, (row[n] as number) / (row[i] as number));
  });
  return voltage;
}

export function pdnNetEstimate(input: {
  nets: BoardNet[];
  tracks: Track[];
  vias: Via[];
  stackup: BoardStackup;
  netId: number;
  currentA: number;
  source: [number, number];
  sink: [number, number];
  /** Source/sink snap onto a copper node within this distance (mm). */
  snapToleranceMm?: number | undefined;
  temperatureC?: number | undefined;
  temperatureRiseC?: number | undefined;
  platingThicknessUm?: number | undefined;
  maxVoltageDropV?: number | undefined;
}): PdnNetEstimate {
  const currentA = positive('currentA', input.currentA);
  const net = input.nets.find((entry) => entry.id === input.netId);
  if (!net) throw new RangeError(`Net ${input.netId} is not on the board; PDN estimate refused`);
  const temperatureC = input.temperatureC ?? 25;
  const riseC = positive('temperatureRiseC', input.temperatureRiseC ?? 10);
  const rho = RHO_CU * (1 + ALPHA_CU * (temperatureC - 20));
  const copper = copperLayers(input.stackup);
  const layerOf = (name: string) => {
    const layer = copper.get(name);
    if (!layer)
      throw new RangeError(
        `Layer ${name} is not a copper entry in the stackup; PDN estimate refused`,
      );
    return layer;
  };

  const edges: Edge[] = [];
  const nodes = new Map<string, { x: number; y: number; layer: string }>();
  const addNode = (x: number, y: number, layer: string) => {
    const key = nodeKey(x, y, layer);
    if (!nodes.has(key)) nodes.set(key, { x, y, layer });
    return key;
  };

  for (const track of input.tracks.filter((t) => t.netId === input.netId)) {
    const layer = layerOf(track.layer);
    const widthMm = positive(`Track ${track.uuid} width`, track.width);
    const lengthMm = Math.hypot(track.end[0] - track.start[0], track.end[1] - track.start[1]);
    if (lengthMm <= 0) continue; // zero-length segment carries no drop
    const crossSectionMm2 = widthMm * layer.thicknessMm;
    const resistanceOhm = (rho * (lengthMm / 1000)) / (crossSectionMm2 / 1e6);
    edges.push({
      a: addNode(track.start[0], track.start[1], track.layer),
      b: addNode(track.end[0], track.end[1], track.layer),
      conductance: 1 / resistanceOhm,
      segment: {
        kind: 'track',
        uuid: track.uuid,
        layer: track.layer,
        lengthMm,
        resistanceOhm,
        crossSectionMm2,
        capacityA: trackCurrentCapacity({
          widthMm,
          copperThicknessUm: layer.thicknessMm * 1000,
          temperatureRiseC: riseC,
          layer: layer.external ? 'external' : 'internal',
        }).currentA,
      },
    });
  }
  for (const via of input.vias.filter((v) => v.netId === input.netId)) {
    const [from, to] = via.layers;
    const spanMm = Math.abs(layerOf(to).centreMm - layerOf(from).centreMm);
    if (spanMm <= 0)
      throw new RangeError(`Via ${via.uuid} spans ${from} to ${to} with no stackup distance`);
    const barrel = viaProperties({
      drillMm: positive(`Via ${via.uuid} drill`, via.drill),
      platingThicknessUm: positive('platingThicknessUm', input.platingThicknessUm ?? 25),
      boardThicknessMm: spanMm,
      temperatureRiseC: riseC,
    });
    // viaProperties uses 20 °C resistivity; rescale to the conductor temperature.
    const resistanceOhm = barrel.resistanceOhm * (rho / RHO_CU);
    edges.push({
      a: addNode(via.x, via.y, from),
      b: addNode(via.x, via.y, to),
      conductance: 1 / resistanceOhm,
      segment: {
        kind: 'via',
        uuid: via.uuid,
        layer: `${from}→${to}`,
        lengthMm: spanMm,
        resistanceOhm,
        crossSectionMm2: barrel.barrelAreaMm2,
        capacityA: barrel.currentCapacityA,
      },
    });
  }
  if (edges.length === 0)
    throw new RangeError(`Net ${net.name} has no routed tracks or vias; PDN estimate refused`);

  const tolerance = positive('snapToleranceMm', input.snapToleranceMm ?? 0.5);
  const snap = (point: [number, number], label: string) => {
    let best: string | null = null;
    let bestDistance = Infinity;
    for (const [key, node] of nodes) {
      const distance = Math.hypot(node.x - point[0], node.y - point[1]);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = key;
      }
    }
    if (!best || bestDistance > tolerance)
      throw new RangeError(
        `${label} (${point[0]}, ${point[1]}) is ${bestDistance.toFixed(3)}mm from net ` +
          `${net.name} copper, beyond the ${tolerance}mm snap tolerance; PDN estimate refused`,
      );
    return best;
  };
  const source = snap(input.source, 'Source');
  const sink = snap(input.sink, 'Sink');
  if (source === sink)
    throw new RangeError('Source and sink snap to the same copper node; PDN estimate refused');

  // Restrict to the source's connected component; the sink must be in it.
  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    adjacency.set(edge.a, [...(adjacency.get(edge.a) ?? []), edge.b]);
    adjacency.set(edge.b, [...(adjacency.get(edge.b) ?? []), edge.a]);
  }
  const component = new Set<string>([source]);
  const queue = [source];
  while (queue.length > 0) {
    for (const next of adjacency.get(queue.pop() as string) ?? []) {
      if (!component.has(next)) {
        component.add(next);
        queue.push(next);
      }
    }
  }
  if (!component.has(sink))
    throw new RangeError(
      `Sink is on copper disconnected from the source on net ${net.name}; PDN estimate refused`,
    );
  if (component.size > MAX_NODES)
    throw new RangeError(
      `Net ${net.name} has ${component.size} copper nodes, over the ${MAX_NODES}-node ` +
        'PDN estimate limit; split the net or estimate a sub-path',
    );

  const voltage = solveVoltages(edges, component, source, sink, currentA, net.name);

  const segments: PdnSegmentResult[] = edges
    .filter((edge) => component.has(edge.a) && component.has(edge.b))
    .map((edge) => {
      const drop = (voltage.get(edge.a) as number) - (voltage.get(edge.b) as number);
      const segmentCurrent = drop * edge.conductance;
      const { crossSectionMm2, ...segment } = edge.segment;
      return {
        ...segment,
        currentA: segmentCurrent,
        currentDensityAmm2: Math.abs(segmentCurrent) / crossSectionMm2,
        utilisation: Math.abs(segmentCurrent) / segment.capacityA,
        voltageDropV: drop,
      };
    })
    .sort((a, b) => b.utilisation - a.utilisation);

  const voltageDropV = voltage.get(source) as number;
  return {
    netId: net.id,
    netName: net.name,
    currentA,
    voltageDropV,
    effectiveResistanceOhm: voltageDropV / currentA,
    powerW: voltageDropV * currentA,
    segments,
    bottleneck: segments[0] ?? null,
    maxCurrentDensityAmm2: Math.max(...segments.map((s) => s.currentDensityAmm2)),
    withinBudget:
      input.maxVoltageDropV === undefined
        ? null
        : voltageDropV <= positive('maxVoltageDropV', input.maxVoltageDropV),
    assumptions: [
      `Conductor temperature ${temperatureC} °C; IPC-2221 capacity at ${riseC} °C rise`,
      'Track and via-barrel copper only; zone/pour copper and pad spreading not modelled',
      'Copper not connected to the source is excluded from the estimate',
    ],
  };
}

/** Estimate several nets at once, worst voltage drop first. */
export function pdnReport(
  input: Omit<Parameters<typeof pdnNetEstimate>[0], 'netId' | 'currentA' | 'source' | 'sink'> & {
    requests: Array<{
      netId: number;
      currentA: number;
      source: [number, number];
      sink: [number, number];
      maxVoltageDropV?: number | undefined;
    }>;
  },
): PdnNetEstimate[] {
  if (input.requests.length === 0) throw new RangeError('requests must not be empty');
  const { requests, ...shared } = input;
  return requests
    .map((request) => pdnNetEstimate({ ...shared, ...request }))
    .sort((a, b) => b.voltageDropV - a.voltageDropV);
}
