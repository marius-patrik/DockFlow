import type {
  CadGenerativeLoadCase,
  CadGenerativeMethod,
  CadSimulationSelector,
} from '@dockflow/lib/cad/cad-types/part-03';
import type { PartialUndefined } from '@dockflow/lib/omit-undefined';

export interface CadGenerativeManufacturing {
  id: string;
  method: CadGenerativeMethod;
  /** Additive build direction / casting draw direction (unit-ish). */
  direction?: [number, number, number] | undefined;
  /** Additive: max self-supporting overhang from horizontal, degrees. */
  overhangAngleDeg?: number | undefined;
  /** Milling: tool access directions. */
  toolAccessDirections?: Array<[number, number, number]> | undefined;
  /** Milling: smallest tool radius, mm (min feature radius). */
  minToolRadiusMm?: number | undefined;
}

export interface CadGenerativeStudy {
  id: string;
  name: string;
  divisions?: number | undefined;
  /** Geometry kept solid in every outcome. */
  preserveSelectors?: CadSimulationSelector[] | undefined;
  /** Geometry kept void in every outcome. */
  obstacleSelectors?: CadSimulationSelector[] | undefined;
  loadCases: CadGenerativeLoadCase[];
  manufacturing: CadGenerativeManufacturing[];
  materialCandidates: Array<{ materialId: string; costPerKg?: number | undefined }>;
  objective: 'minimise-mass' | 'maximise-stiffness';
  safetyFactorTarget?: number | undefined;
  massTargetFraction?: number | undefined;
  iterations?: number | undefined;
}

export interface CadGenerativeOutcome {
  id: string;
  studyId: string;
  materialId: string;
  materialName: string;
  method: CadGenerativeMethod;
  densities: number[];
  elementCentres: number[];
  elementSizeMm: [number, number, number];
  vonMisesMpa: number[];
  massGrams: number;
  volumeMm3: number;
  massFraction: number;
  /** Total applied load / max displacement, N/mm. */
  stiffnessNPerMm: number;
  maxDisplacementMm: number;
  maxVonMisesMpa: number;
  minSafetyFactor: number;
  estimatedCost: number;
  /** 0–1: share of kept material satisfying the method filter. */
  manufacturability: number;
  /** SVG projection thumbnail (max density along Z). */
  thumbnailSvg: string;
  warnings: string[];
}

/** CAM / manufacturing (parity §13): setups, tools, 2D operations,
 * toolpaths, simulation and G-code posts. Units: mm, mm/min, rpm. */
export type CadCamToolKind =
  | 'flat-endmill'
  | 'ball-endmill'
  | 'bull-nose'
  | 'drill'
  | 'tap'
  | 'chamfer'
  | 'v-bit'
  | 'turning'
  | 'boring-bar';

export interface CadCamTool {
  id: string;
  name: string;
  kind: CadCamToolKind;
  diameterMm: number;
  cornerRadiusMm?: number | undefined;
  flutes: number;
  fluteLengthMm: number;
  overallLengthMm: number;
  material: 'carbide' | 'hss' | 'ceramic';
  holderDiameterMm: number;
  holderLengthMm: number;
  stickOutMm: number;
  toolNumber: number;
  /** Tap / thread-mill pitch, mm. */
  threadPitchMm?: number | undefined;
  /** Chamfer / V-bit included angle, degrees. */
  angleDeg?: number | undefined;
}

export type CadCamPostId = 'fanuc' | 'haas' | 'mazak' | 'grbl' | 'marlin';

export interface CadCamMachine {
  id: string;
  name: string;
  kind: 'mill' | 'turn' | 'mill-turn';
  axes: 3 | 4 | 5;
  travelMm: [number, number, number];
  maxSpindleRpm: number;
  maxFeedMmMin: number;
  postId: CadCamPostId;
}

export interface CadCamBounds {
  min: [number, number, number];
  max: [number, number, number];
}

export type CadCamOperationKind =
  | 'face'
  | 'adaptive-clearing'
  | 'pocket'
  | 'contour'
  | 'slot'
  | 'thread-mill'
  | 'bore'
  | 'engrave'
  | 'trace'
  | 'chamfer'
  | 'drill'
  // 3D milling (§13 slice 13): surface strategies over a heightfield /
  // analytic surface inside the operation geometry boundary.
  | 'adaptive-3d'
  | 'horizontal-clearing'
  | 'parallel-finishing'
  | 'contour-finishing'
  | 'scallop-finishing'
  | 'pencil-finishing'
  | 'radial-finishing'
  | 'spiral-finishing'
  | 'morphed-spiral'
  | 'flow-finishing'
  | 'steep-shallow'
  | 'flat-finishing'
  | 'indexed-3plus2'
  | 'swarf'
  | 'multi-axis-contour'
  // Turning (§13 slice 13): geometry polyline points are
  // [axial Z, radius] profile points; moves emit X = diameter, Z = axial.
  | 'turn-rough'
  | 'turn-finish'
  | 'groove-part'
  | 'thread-turn'
  | 'turn-drill'
  | 'live-tool'
  | 'subspindle-transfer'
  // Probing (§13 slice 13).
  | 'probe';

/** Target surface for 3D strategies: analytic shape or sampled
 * heightfield (grid values are Z offsets from the operation base,
 * row-major over gridBounds [minX, minY, maxX, maxY]). */
export interface CadCamSurface {
  kind: 'dome' | 'dish' | 'wave' | 'saddle' | 'plane' | 'heightfield';
  amplitudeMm?: number | undefined;
  wavelengthMm?: number | undefined;
  /** Absolute Z of the surface base; defaults to topZ - depth. */
  baseZMm?: number | undefined;
  grid?: number[][] | undefined;
  gridBounds?: [number, number, number, number] | undefined;
}

export type CadCamGeometry =
  | { kind: 'rect'; x: number; y: number; width: number; height: number }
  | { kind: 'circle'; cx: number; cy: number; radius: number }
  | { kind: 'polygon'; points: Array<[number, number]> }
  | { kind: 'points'; points: Array<[number, number]> }
  | { kind: 'polyline'; points: Array<[number, number]>; closed?: boolean | undefined };

export interface CadCamOperation {
  id: string;
  name: string;
  kind: CadCamOperationKind;
  toolId: string;
  geometry: CadCamGeometry;
  /** Surface the operation starts from, model Z. Defaults to stock top. */
  topZMm?: number | undefined;
  depthMm: number;
  stepdownMm?: number | undefined;
  /** Stepover as a fraction of tool diameter (0–1). */
  stepoverFraction?: number | undefined;
  stockToLeaveMm?: number | undefined;
  feedMmMin?: number | undefined;
  plungeFeedMmMin?: number | undefined;
  spindleRpm?: number | undefined;
  safeZMm?: number | undefined;
  compensation?: 'computer' | 'control' | 'wear' | 'none' | undefined;
  leadInMm?: number | undefined;
  leadOutMm?: number | undefined;
  tabs?: { count: number; widthMm: number; heightMm: number } | undefined;
  drillCycle?:
    | 'drill'
    | 'peck'
    | 'chip-break'
    | 'ream'
    | 'bore'
    | 'counterbore'
    | 'tap'
    | undefined;
  peckMm?: number | undefined;
  pitchMm?: number | undefined;
  finishingPasses?: number | undefined;
  rampAngleDeg?: number | undefined;
  suppressed?: boolean | undefined;
  /** 3D strategies: target surface inside the geometry boundary. */
  surface?: CadCamSurface | undefined;
  /** Parallel / flow pass direction, degrees. */
  angleDeg?: number | undefined;
  /** Scallop finishing: maximum cusp height between passes, mm. */
  scallopHeightMm?: number | undefined;
  /** Steep-and-shallow split / flat detection slope limit, degrees. */
  slopeThresholdDeg?: number | undefined;
  /** 3D adaptive rest machining: stock top left by previous ops, mm Z. */
  restStockTopMm?: number | undefined;
  /** 3+2 indexed work plane orientation, degrees. */
  workPlane?: { tiltDeg: number; rotateDeg: number } | undefined;
  /** Multi-axis: preferred tool-axis tilt from vertical / hard limit. */
  toolAxisTiltDeg?: number | undefined;
  maxToolAxisDeg?: number | undefined;
  /** Flow finishing: width across the guide curve, mm. */
  flowWidthMm?: number | undefined;
  /** Thread milling / turning: internal or external thread. */
  threadSide?: 'internal' | 'external' | undefined;
  /** Thread turning: number of starts + infeed strategy. */
  threadStarts?: number | undefined;
  infeed?: 'radial' | 'flank' | 'modified-flank' | undefined;
  /** Groove/part: axial position + width; parting cuts to centre. */
  grooveZMm?: number | undefined;
  grooveWidthMm?: number | undefined;
  parting?: boolean | undefined;
  /** Turning roughing: groove zones kept clear (grooving-aware). */
  grooves?: Array<{ zMm: number; widthMm: number; depthMm: number }> | undefined;
  /** Live-tool: face contour or radial cross drilling. */
  liveToolMode?: 'face-contour' | 'cross-drill' | undefined;
  /** Probing cycle kind + approach distance. */
  probeKind?: 'surface' | 'edge' | 'bore' | undefined;
  probeApproachMm?: number | undefined;
}

export interface CadCamOperationTemplate {
  id: string;
  name: string;
  kind: CadCamOperationKind;
  params: PartialUndefined<Omit<CadCamOperation, 'id' | 'name' | 'kind' | 'geometry'>>;
}

export interface CadCamSetup {
  id: string;
  name: string;
  stock: {
    kind: 'box' | 'cylinder' | 'from-body';
    /** Box size / cylinder [diameter, diameter, height], mm. */
    sizeMm: [number, number, number];
    /** Extra stock per side around the body (from-body), mm. */
    offsetMm: [number, number, number];
    /** Stock min corner in model coords (box/cylinder). */
    originMm?: [number, number, number] | undefined;
  };
  /** Work coordinate system: origin in model coords + axis mapping
   * (permutation of 'xyz', e.g. 'xyz' model axes, 'xzy' Y-up machines). */
  wcs: { originMm: [number, number, number]; axes: string; offsetCode?: string | undefined };
  machineId: string;
  /** Physical material id (§10) driving speeds-and-feeds presets. */
  materialId: string;
  fixtureName?: string | undefined;
  fixtureBounds?: CadCamBounds[] | undefined;
  avoidBounds?: CadCamBounds[] | undefined;
  /** Lathe setup (§13 turning): chuck, bar stock, spindle limit. */
  lathe?:
    | {
        chuckDiameterMm: number;
        chuckLengthMm: number;
        stockDiameterMm: number;
        stockLengthMm: number;
        maxSpindleRpm: number;
        subSpindle?: boolean | undefined;
        subChuckDiameterMm?: number | undefined;
      }
    | undefined;
  operations: CadCamOperation[];
  /** Hash of the inputs the last generation ran on; stale when it differs. */
  generatedHash?: string | undefined;
}

export interface CadCamMove {
  type: 'rapid' | 'feed' | 'plunge';
  x: number;
  y: number;
  z: number;
  feedMmMin?: number;
  /** Rotary axes for 3+2 / simultaneous multi-axis / live-tool (C). */
  aDeg?: number;
  bDeg?: number;
  cDeg?: number;
  /** Unit tool-axis vector (multi-axis / swarf), model coords. */
  toolAxis?: [number, number, number];
}

export interface CadCamOperationResult {
  operationId: string;
  name: string;
  kind: CadCamOperationKind;
  toolId: string;
  toolName: string;
  toolNumber: number;
  spindleRpm: number;
  feedMmMin: number;
  plungeFeedMmMin: number;
  moves: CadCamMove[];
  cuttingDistanceMm: number;
  rapidDistanceMm: number;
  timeSeconds: number;
  warnings: string[];
  drill?:
    | {
        cycle: NonNullable<CadCamOperation['drillCycle']>;
        points: Array<[number, number]>;
        depthZMm: number;
        retractZMm: number;
        peckMm?: number | undefined;
        pitchMm?: number | undefined;
      }
    | undefined;
  /** Strategy metrics: coverage, rest fraction, flat area, … */
  metrics?: Record<string, number> | undefined;
  /** Indexed work-plane orientation (3+2). */
  orientation?: { aDeg: number; bDeg: number } | undefined;
  /** Turning cycle metadata for canned-cycle posts. */
  turning?:
    | {
        cycle: 'thread' | 'groove' | 'part' | 'transfer' | 'live-tool';
        pitchMm?: number | undefined;
        starts?: number | undefined;
        infeed?: NonNullable<CadCamOperation['infeed']> | undefined;
        events?: string[] | undefined;
      }
    | undefined;
  /** Probing cycle metadata: touch points + macro per point. */
  probe?:
    | {
        kind: NonNullable<CadCamOperation['probeKind']>;
        points: Array<[number, number, number]>;
        macros: string[];
      }
    | undefined;
}

export interface CadCamResult {
  setupId: string;
  setupName: string;
  hash: string;
  stockBounds: CadCamBounds;
  operations: CadCamOperationResult[];
  totalTimeSeconds: number;
  toolChanges: number;
  warnings: string[];
}

export interface CadCamSimulation {
  gridX: number;
  gridY: number;
  cellMm: number;
  /** Remaining stock top Z per cell, row-major (y rows). */
  heightsMm: number[];
  stockVolumeMm3: number;
  remainingVolumeMm3: number;
  removedVolumeMm3: number;
  remainingFraction: number;
  gougeCells: number;
  holderCollisions: number;
  rapidInStockMoves: number;
  fixtureCollisions: number;
  warnings: string[];
}
