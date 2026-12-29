import type {
  CadCameraPose,
  CadDisplayStyle,
  CadNamedView,
  CadSelectionFilter,
  CadStandardView,
  CadVec3,
  CadViewportState,
} from './viewport-types';

export type {
  CadCameraPose,
  CadDisplayStyle,
  CadNamedView,
  CadSelectionFilter,
  CadStandardView,
  CadVec3,
  CadViewportState,
} from './viewport-types';

/**
 * CAD viewport engine (Fusion parity §2): camera poses, ViewCube
 * picking, display/section/visibility/selection state, measure and
 * inspect math over the tessellated mesh. Pure — panel, server and
 * agents share this model; the panel maps poses onto three.js.
 */

export const CAD_STANDARD_VIEWS: CadStandardView[] = [
  'front',
  'back',
  'left',
  'right',
  'top',
  'bottom',
  'isometric',
  'home',
];

export const CAD_DISPLAY_STYLES: CadDisplayStyle[] = [
  'shaded',
  'shaded-edges',
  'wireframe',
  'wireframe-hidden',
];

export const CAD_SELECTION_FILTERS: CadSelectionFilter[] = [
  'bodies',
  'faces',
  'edges',
  'vertices',
  'sketches',
  'components',
  'joints',
];

const HOME_POSE: CadCameraPose = {
  direction: normalize([0.55, -0.68, 0.49]),
  up: [0, 0, 1],
  target: [0, 0, 0],
  distance: 180,
};

export function normalize(v: CadVec3): CadVec3 {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

function isVec3(value: unknown): value is CadVec3 {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizePose(raw: unknown, fallback: CadCameraPose): CadCameraPose {
  const pose = (raw ?? {}) as Partial<CadCameraPose>;
  return {
    direction: isVec3(pose.direction) ? normalize(pose.direction) : fallback.direction,
    up: isVec3(pose.up) ? normalize(pose.up) : fallback.up,
    target: isVec3(pose.target) ? pose.target : fallback.target,
    distance:
      typeof pose.distance === 'number' && Number.isFinite(pose.distance)
        ? clamp(pose.distance, 1, 100000)
        : fallback.distance,
  };
}

const COLOUR = /^#[0-9a-f]{6}$/i;
function colour(value: unknown, fallback: string): string {
  return typeof value === 'string' && COLOUR.test(value) ? value.toLowerCase() : fallback;
}

function stringList(value: unknown, cap: number): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(value.filter((v): v is string => typeof v === 'string' && v.length <= 200)),
  ].slice(0, cap);
}

export function defaultCadViewport(): CadViewportState {
  return {
    pose: HOME_POSE,
    homePose: HOME_POSE,
    namedViews: [],
    cameraMode: 'perspective',
    focalLength: 50,
    orbitMode: 'free',
    displayStyle: 'shaded-edges',
    hiddenLineQuality: 'medium',
    background: '#18181b',
    backgroundGradient: false,
    gridVisible: true,
    gridSpacing: 10,
    originVisible: true,
    groundVisible: false,
    shadowsVisible: false,
    componentColourCycling: false,
    bodyOpacity: 1,
    sectionEnabled: false,
    sectionAxis: 'x',
    sectionOffset: 0,
    sectionFlipped: false,
    sectionCapColour: '#f59e0b',
    hiddenIds: [],
    selectionFilter: 'bodies',
    selectionSets: [],
    treeFilter: '',
    treeCollapsedIds: [],
  };
}

/** Junk-tolerant repair; absent state = stock viewport. */
export function normalizeCadViewport(raw: unknown): CadViewportState {
  const base = defaultCadViewport();
  if (!raw || typeof raw !== 'object') return base;
  const v = raw as Partial<CadViewportState>;
  const namedViews: CadNamedView[] = Array.isArray(v.namedViews)
    ? v.namedViews
        .filter(
          (view): view is CadNamedView =>
            !!view && typeof view.id === 'string' && typeof view.name === 'string',
        )
        .slice(0, 100)
        .map((view) => ({
          id: view.id.slice(0, 100),
          name: view.name.slice(0, 120),
          pose: normalizePose(view.pose, HOME_POSE),
          workspace: ['design', 'render', 'animation'].includes(view.workspace)
            ? view.workspace
            : 'design',
        }))
    : [];
  return {
    pose: normalizePose(v.pose, HOME_POSE),
    homePose: normalizePose(v.homePose, HOME_POSE),
    namedViews,
    cameraMode: v.cameraMode === 'orthographic' ? 'orthographic' : 'perspective',
    focalLength:
      typeof v.focalLength === 'number' && Number.isFinite(v.focalLength)
        ? clamp(v.focalLength, 10, 300)
        : base.focalLength,
    orbitMode: ['free', 'turntable', 'constrained'].includes(v.orbitMode ?? '')
      ? (v.orbitMode as CadViewportState['orbitMode'])
      : 'free',
    displayStyle: CAD_DISPLAY_STYLES.includes(v.displayStyle as CadDisplayStyle)
      ? (v.displayStyle as CadDisplayStyle)
      : base.displayStyle,
    hiddenLineQuality: ['low', 'medium', 'high'].includes(v.hiddenLineQuality ?? '')
      ? (v.hiddenLineQuality as CadViewportState['hiddenLineQuality'])
      : 'medium',
    background: colour(v.background, base.background),
    backgroundGradient: v.backgroundGradient === true,
    gridVisible: v.gridVisible !== false,
    gridSpacing:
      typeof v.gridSpacing === 'number' && Number.isFinite(v.gridSpacing)
        ? clamp(v.gridSpacing, 0.1, 10000)
        : base.gridSpacing,
    originVisible: v.originVisible !== false,
    groundVisible: v.groundVisible === true,
    shadowsVisible: v.shadowsVisible === true,
    componentColourCycling: v.componentColourCycling === true,
    bodyOpacity:
      typeof v.bodyOpacity === 'number' && Number.isFinite(v.bodyOpacity)
        ? clamp(v.bodyOpacity, 0.05, 1)
        : 1,
    sectionEnabled: v.sectionEnabled === true,
    sectionAxis: ['x', 'y', 'z'].includes(v.sectionAxis ?? '')
      ? (v.sectionAxis as CadViewportState['sectionAxis'])
      : 'x',
    sectionOffset:
      typeof v.sectionOffset === 'number' && Number.isFinite(v.sectionOffset)
        ? clamp(v.sectionOffset, -100000, 100000)
        : 0,
    sectionFlipped: v.sectionFlipped === true,
    sectionCapColour: colour(v.sectionCapColour, base.sectionCapColour),
    hiddenIds: stringList(v.hiddenIds, 1000),
    selectionFilter: CAD_SELECTION_FILTERS.includes(v.selectionFilter as CadSelectionFilter)
      ? (v.selectionFilter as CadSelectionFilter)
      : 'bodies',
    selectionSets: Array.isArray(v.selectionSets)
      ? v.selectionSets
          .filter((set) => !!set && typeof set.id === 'string' && typeof set.name === 'string')
          .slice(0, 100)
          .map((set) => ({
            id: set.id.slice(0, 100),
            name: set.name.slice(0, 120),
            memberIds: stringList(set.memberIds, 1000),
          }))
      : [],
    treeFilter: typeof v.treeFilter === 'string' ? v.treeFilter.slice(0, 200) : '',
    treeCollapsedIds: stringList(v.treeCollapsedIds, 1000),
  };
}

/** Standard-view pose keeping target + distance from the current pose. */
export function standardViewPose(
  view: CadStandardView,
  current: CadCameraPose,
  home: CadCameraPose = HOME_POSE,
): CadCameraPose {
  const directions: Record<Exclude<CadStandardView, 'home'>, CadVec3> = {
    front: [0, -1, 0],
    back: [0, 1, 0],
    left: [-1, 0, 0],
    right: [1, 0, 0],
    top: [0, 0, 1],
    bottom: [0, 0, -1],
    isometric: normalize([1, -1, 1]),
  };
  if (view === 'home') return { ...home, target: current.target };
  const direction = directions[view];
  const up: CadVec3 = Math.abs(direction[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
  return { direction, up, target: current.target, distance: current.distance };
}

/** ViewCube pick: face/edge/corner signs (-1/0/1 per axis) → pose. */
export function viewCubePose(
  signs: [number, number, number],
  current: CadCameraPose,
): CadCameraPose {
  const direction = normalize([Math.sign(signs[0]), Math.sign(signs[1]), Math.sign(signs[2])]);
  const up: CadVec3 = Math.abs(direction[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
  return { direction, up, target: current.target, distance: current.distance };
}

/** Look-at: camera along the given face/sketch normal. */
export function lookAtPose(normal: CadVec3, current: CadCameraPose): CadCameraPose {
  const direction = normalize(normal);
  const up: CadVec3 = Math.abs(direction[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
  return { direction, up, target: current.target, distance: current.distance };
}

export interface CadBounds {
  min: CadVec3;
  max: CadVec3;
  centre: CadVec3;
  size: CadVec3;
  diagonal: number;
}

export function meshBounds(positions: ArrayLike<number>): CadBounds | null {
  if (positions.length < 3) return null;
  const min: CadVec3 = [Infinity, Infinity, Infinity];
  const max: CadVec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 2 < positions.length; i += 3) {
    for (let axis = 0; axis < 3; axis++) {
      const value = positions[i + axis] ?? Number.NaN;
      if (!Number.isFinite(value)) continue;
      min[axis] = Math.min(min[axis] ?? 0, value);
      max[axis] = Math.max(max[axis] ?? 0, value);
    }
  }
  if (!Number.isFinite(min[0])) return null;
  const size: CadVec3 = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  return {
    min,
    max,
    size,
    centre: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
    diagonal: Math.hypot(...size),
  };
}

/** Zoom fit / zoom-to-selection: frame bounds at the current direction. */
export function fitPose(bounds: CadBounds, current: CadCameraPose, fovDegrees = 45): CadCameraPose {
  const half = Math.max(bounds.diagonal / 2, 1);
  const distance = clamp(half / Math.tan(((fovDegrees / 2) * Math.PI) / 180), 1, 100000);
  return { ...current, target: bounds.centre, distance };
}

/** Focal length (mm, 36mm sensor height 24) → vertical fov degrees. */
export function focalToFov(focalLength: number): number {
  return (2 * Math.atan(12 / clamp(focalLength, 10, 300)) * 180) / Math.PI;
}

/** Grid spacing follows zoom: 1/2/5 × 10^n near distance/20. */
export function gridSpacingForDistance(distance: number): number {
  const target = Math.max(distance, 1) / 20;
  const magnitude = 10 ** Math.floor(Math.log10(target));
  for (const step of [1, 2, 5, 10]) {
    if (step * magnitude >= target) return step * magnitude;
  }
  return 10 * magnitude;
}

export type CadNamedViewOp =
  | { op: 'save'; id: string; name: string; workspace?: CadNamedView['workspace'] | undefined }
  | { op: 'update'; id: string }
  | { op: 'delete'; id: string }
  | { op: 'recall'; id: string }
  | { op: 'set-home' };

export function applyNamedViewOp(
  state: CadViewportState,
  op: CadNamedViewOp,
): { state: CadViewportState; recalled?: CadCameraPose } {
  switch (op.op) {
    case 'save': {
      const view: CadNamedView = {
        id: op.id,
        name: op.name.slice(0, 120) || 'View',
        pose: state.pose,
        workspace: op.workspace ?? 'design',
      };
      const namedViews = [...state.namedViews.filter((entry) => entry.id !== op.id), view].slice(
        -100,
      );
      return { state: { ...state, namedViews } };
    }
    case 'update':
      return {
        state: {
          ...state,
          namedViews: state.namedViews.map((entry) =>
            entry.id === op.id ? { ...entry, pose: state.pose } : entry,
          ),
        },
      };
    case 'delete':
      return {
        state: { ...state, namedViews: state.namedViews.filter((e) => e.id !== op.id) },
      };
    case 'recall': {
      const view = state.namedViews.find((entry) => entry.id === op.id);
      if (!view) return { state };
      return { state: { ...state, pose: view.pose }, recalled: view.pose };
    }
    case 'set-home':
      return { state: { ...state, homePose: state.pose } };
  }
}

export type CadVisibilityOp =
  | { op: 'hide'; ids: string[] }
  | { op: 'show'; ids: string[] }
  | { op: 'isolate'; ids: string[]; allIds: string[] }
  | { op: 'show-all' }
  | { op: 'invert'; allIds: string[] };

export function applyVisibilityOp(state: CadViewportState, op: CadVisibilityOp): CadViewportState {
  switch (op.op) {
    case 'hide':
      return { ...state, hiddenIds: [...new Set([...state.hiddenIds, ...op.ids])] };
    case 'show':
      return { ...state, hiddenIds: state.hiddenIds.filter((id) => !op.ids.includes(id)) };
    case 'isolate':
      return { ...state, hiddenIds: op.allIds.filter((id) => !op.ids.includes(id)) };
    case 'show-all':
      return { ...state, hiddenIds: [] };
    case 'invert':
      return {
        ...state,
        hiddenIds: op.allIds.filter((id) => !state.hiddenIds.includes(id)),
      };
  }
}

/** Click selection semantics: plain replaces, shift toggles. */
export function applyClickSelection(
  current: string[],
  picked: string | null,
  shift: boolean,
): string[] {
  if (!picked) return shift ? current : [];
  if (!shift) return [picked];
  return current.includes(picked) ? current.filter((id) => id !== picked) : [...current, picked];
}

export interface CadProjectedPoint {
  id: string;
  x: number;
  y: number;
  /** Extent radius in screen units (crossing = intersects). */
  radius?: number;
}

/** Window select = fully inside; crossing = intersects the box. */
export function boxSelect(
  points: CadProjectedPoint[],
  box: { x1: number; y1: number; x2: number; y2: number },
  mode: 'window' | 'crossing',
): string[] {
  const [minX, maxX] = [Math.min(box.x1, box.x2), Math.max(box.x1, box.x2)];
  const [minY, maxY] = [Math.min(box.y1, box.y2), Math.max(box.y1, box.y2)];
  return points
    .filter((point) => {
      const r = mode === 'crossing' ? (point.radius ?? 0) : 0;
      return (
        point.x + r >= minX && point.x - r <= maxX && point.y + r >= minY && point.y - r <= maxY
      );
    })
    .map((point) => point.id);
}

/** Priority cycling over overlapping hits (long-press list order). */
export function cycleHit(hits: string[], current: string | null): string | null {
  if (hits.length === 0) return null;
  const index = current ? hits.indexOf(current) : -1;
  return hits[(index + 1) % hits.length] ?? null;
}

export type CadSelectionSetOp =
  | { op: 'save'; id: string; name: string; memberIds: string[] }
  | { op: 'add'; id: string; memberIds: string[] }
  | { op: 'remove'; id: string; memberIds: string[] }
  | { op: 'delete'; id: string };

export function applySelectionSetOp(
  state: CadViewportState,
  op: CadSelectionSetOp,
): CadViewportState {
  switch (op.op) {
    case 'save':
      return {
        ...state,
        selectionSets: [
          ...state.selectionSets.filter((set) => set.id !== op.id),
          {
            id: op.id,
            name: op.name.slice(0, 120) || 'Set',
            memberIds: [...new Set(op.memberIds)],
          },
        ].slice(-100),
      };
    case 'add':
      return {
        ...state,
        selectionSets: state.selectionSets.map((set) =>
          set.id === op.id
            ? { ...set, memberIds: [...new Set([...set.memberIds, ...op.memberIds])] }
            : set,
        ),
      };
    case 'remove':
      return {
        ...state,
        selectionSets: state.selectionSets.map((set) =>
          set.id === op.id
            ? { ...set, memberIds: set.memberIds.filter((id) => !op.memberIds.includes(id)) }
            : set,
        ),
      };
    case 'delete':
      return { ...state, selectionSets: state.selectionSets.filter((s) => s.id !== op.id) };
  }
}

/** Deterministic component colour cycling palette. */
export const CAD_CYCLE_COLOURS: [string, ...string[]] = [
  '#60a5fa',
  '#f87171',
  '#34d399',
  '#fbbf24',
  '#a78bfa',
  '#f472b6',
  '#22d3ee',
  '#a3e635',
  '#fb923c',
  '#94a3b8',
];

export function cycleColour(index: number): string {
  return CAD_CYCLE_COLOURS[Math.abs(Math.trunc(index)) % CAD_CYCLE_COLOURS.length]!;
}

// ---- Measure / inspect over the tessellated mesh ----

export function measureDistance(
  a: CadVec3,
  b: CadVec3,
): {
  distance: number;
  delta: CadVec3;
} {
  const delta: CadVec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  return { distance: Math.hypot(...delta), delta };
}

export function measureAngle(a: CadVec3, vertex: CadVec3, b: CadVec3): number {
  const u = normalize([a[0] - vertex[0], a[1] - vertex[1], a[2] - vertex[2]]);
  const v = normalize([b[0] - vertex[0], b[1] - vertex[1], b[2] - vertex[2]]);
  const dot = clamp(u[0] * v[0] + u[1] * v[1] + u[2] * v[2], -1, 1);
  return (Math.acos(dot) * 180) / Math.PI;
}

export function triangleArea(a: CadVec3, b: CadVec3, c: CadVec3): number {
  const u: CadVec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v: CadVec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return (
    Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2
  );
}

export interface CadMeshInspect {
  bounds: CadBounds | null;
  centreOfMass: CadVec3 | null;
  surfaceArea: number;
  volume: number;
  triangleCount: number;
  /** Mean |normal·pull| draft classification counts. */
  draft: { positive: number; neutral: number; negative: number };
  thicknessEstimate: number | null;
}

/** Signed-tetra volume + area-weighted centroid over an indexed mesh. */
export function inspectMesh(
  positions: ArrayLike<number>,
  indices: ArrayLike<number>,
  pullDirection: CadVec3 = [0, 0, 1],
): CadMeshInspect {
  const bounds = meshBounds(positions);
  let volume = 0;
  let surfaceArea = 0;
  const centroid: CadVec3 = [0, 0, 0];
  const draft = { positive: 0, neutral: 0, negative: 0 };
  const pull = normalize(pullDirection);
  const vertex = (index: number): CadVec3 => [
    positions[index * 3] ?? 0,
    positions[index * 3 + 1] ?? 0,
    positions[index * 3 + 2] ?? 0,
  ];
  let triangles = 0;
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const a = vertex(indices[i] ?? 0);
    const b = vertex(indices[i + 1] ?? 0);
    const c = vertex(indices[i + 2] ?? 0);
    if (![...a, ...b, ...c].every(Number.isFinite)) continue;
    triangles++;
    const area = triangleArea(a, b, c);
    surfaceArea += area;
    const tetra =
      (a[0] * (b[1] * c[2] - b[2] * c[1]) -
        a[1] * (b[0] * c[2] - b[2] * c[0]) +
        a[2] * (b[0] * c[1] - b[1] * c[0])) /
      6;
    volume += tetra;
    for (let axis = 0; axis < 3; axis++) {
      centroid[axis] =
        (centroid[axis] ?? 0) + (((a[axis] ?? 0) + (b[axis] ?? 0) + (c[axis] ?? 0)) / 4) * tetra;
    }
    const u: CadVec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v: CadVec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const normal = normalize([
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ]);
    const facing = normal[0] * pull[0] + normal[1] * pull[1] + normal[2] * pull[2];
    if (facing > 0.05) draft.positive++;
    else if (facing < -0.05) draft.negative++;
    else draft.neutral++;
  }
  const centreOfMass: CadVec3 | null =
    Math.abs(volume) > 1e-9
      ? [centroid[0] / volume, centroid[1] / volume, centroid[2] / volume]
      : (bounds?.centre ?? null);
  return {
    bounds,
    centreOfMass,
    surfaceArea,
    volume: Math.abs(volume),
    triangleCount: triangles,
    draft,
    // Mean wall estimate for a closed solid: 2V/A.
    thicknessEstimate: surfaceArea > 0 ? (2 * Math.abs(volume)) / surfaceArea : null,
  };
}

/** Minimum distance between two point sets (bounded scan). */
export function minDistanceBetween(
  a: CadVec3[],
  b: CadVec3[],
): { distance: number; aIndex: number; bIndex: number } | null {
  if (a.length === 0 || b.length === 0) return null;
  let best = { distance: Infinity, aIndex: 0, bIndex: 0 };
  const cap = 2000;
  for (let i = 0; i < Math.min(a.length, cap); i++) {
    for (let j = 0; j < Math.min(b.length, cap); j++) {
      const distance = Math.hypot(
        (a[i]?.[0] ?? 0) - (b[j]?.[0] ?? 0),
        (a[i]?.[1] ?? 0) - (b[j]?.[1] ?? 0),
        (a[i]?.[2] ?? 0) - (b[j]?.[2] ?? 0),
      );
      if (distance < best.distance) best = { distance, aIndex: i, bIndex: j };
    }
  }
  return best;
}

/** Bbox interference volume between two bodies (0 = clear). */
export function interferenceVolume(a: CadBounds, b: CadBounds): number {
  let volume = 1;
  for (let axis = 0; axis < 3; axis++) {
    const overlap =
      Math.min(a.max[axis] ?? 0, b.max[axis] ?? 0) - Math.max(a.min[axis] ?? 0, b.min[axis] ?? 0);
    if (overlap <= 0) return 0;
    volume *= overlap;
  }
  return volume;
}

/**
 * Section analysis: intersect mesh triangles with an axis plane,
 * chain segments into loops by endpoint proximity, shoelace area.
 * Open chains contribute their segment length only.
 */
export function sectionAnalysis(
  positions: ArrayLike<number>,
  indices: ArrayLike<number>,
  axis: 'x' | 'y' | 'z',
  offset: number,
): { area: number; segmentCount: number; perimeter: number } {
  const axisIndex = ({ x: 0, y: 1, z: 2 } as const)[axis];
  const [uAxis = 0, vAxis = 1] = [0, 1, 2].filter((a) => a !== axisIndex);
  const segments: Array<[[number, number], [number, number]]> = [];
  const vertex = (index: number): CadVec3 => [
    positions[index * 3] ?? 0,
    positions[index * 3 + 1] ?? 0,
    positions[index * 3 + 2] ?? 0,
  ];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const tri: [CadVec3, CadVec3, CadVec3] = [
      vertex(indices[i] ?? 0),
      vertex(indices[i + 1] ?? 0),
      vertex(indices[i + 2] ?? 0),
    ];
    const points: Array<[number, number]> = [];
    for (let edge = 0; edge < 3; edge++) {
      const a = tri[edge]!;
      const b = tri[(edge + 1) % 3]!;
      const da = a[axisIndex] - offset;
      const db = b[axisIndex] - offset;
      if ((da < 0 && db < 0) || (da > 0 && db > 0) || da === db) continue;
      const t = da / (da - db);
      points.push([
        (a[uAxis] ?? 0) + ((b[uAxis] ?? 0) - (a[uAxis] ?? 0)) * t,
        (a[vAxis] ?? 0) + ((b[vAxis] ?? 0) - (a[vAxis] ?? 0)) * t,
      ]);
    }
    if (points.length === 2) segments.push([points[0]!, points[1]!]);
  }
  let perimeter = 0;
  for (const [a, b] of segments) perimeter += Math.hypot(b[0] - a[0], b[1] - a[1]);
  // Chain segments into loops.
  const key = (p: [number, number]) => `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)}`;
  const byStart = new Map<string, number[]>();
  segments.forEach((segment, index) => {
    for (const end of segment) {
      const list = byStart.get(key(end)) ?? [];
      list.push(index);
      byStart.set(key(end), list);
    }
  });
  const used = new Set<number>();
  let area = 0;
  for (let start = 0; start < segments.length; start++) {
    if (used.has(start)) continue;
    const loop: Array<[number, number]> = [segments[start]![0], segments[start]![1]];
    used.add(start);
    for (let guard = 0; guard < segments.length; guard++) {
      const tail = loop[loop.length - 1]!;
      if (loop.length > 2 && key(tail) === key(loop[0]!)) break;
      const next = (byStart.get(key(tail)) ?? []).find((index) => !used.has(index));
      if (next === undefined) break;
      used.add(next);
      const [a, b] = segments[next]!;
      loop.push(key(a) === key(tail) ? b : a);
    }
    if (loop.length > 3 && key(loop[loop.length - 1]!) === key(loop[0]!)) {
      let shoelace = 0;
      for (let i = 0; i < loop.length - 1; i++) {
        shoelace +=
          (loop[i]?.[0] ?? 0) * (loop[i + 1]?.[1] ?? 0) -
          (loop[i + 1]?.[0] ?? 0) * (loop[i]?.[1] ?? 0);
      }
      area += Math.abs(shoelace) / 2;
    }
  }
  return { area, segmentCount: segments.length, perimeter };
}

/** Browser-tree filter: diacritics-folded substring over names. */
export function filterTreeNames<T extends { name: string }>(items: T[], filter: string): T[] {
  const needle = filter
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (!needle) return items;
  return items.filter((item) =>
    item.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .includes(needle),
  );
}
