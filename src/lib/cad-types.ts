/**
 * CAD design document contract (docs/plans/fusion360-editor.md).
 * Import-free and server-safe: the document is a feature program —
 * sketches + extrudes — recomputed by the OCCT kernel server-side.
 * Units are millimetres.
 */

import type { CadCustomisation } from './cad/customisation-types';
import type { CadDrawing } from './cad/drawing-types';
import type { CadElectronicsLink } from './cad/electronics-types';
import type { CadRenderGalleryEntry, CadRenderScene, CadStoryboard } from './cad/render-types';
import type { CadViewportState } from './cad/viewport-types';

export type * from './cad/customisation-types';
export type * from './cad/drawing-types';
export type * from './cad/electronics-types';
export type * from './cad/render-types';
export type * from './cad/viewport-types';

/**
 * Entity role (parity §3): construction/centreline/reference
 * entities never form profile faces; centreline entities are the
 * revolve/pattern axis candidates. Absent = normal profile geometry.
 */
export type CadSketchEntityRole = 'normal' | 'construction' | 'centreline' | 'reference';

export type CadSketchEntity =
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; role?: CadSketchEntityRole }
  | {
      type: 'arc';
      x1: number;
      y1: number;
      xm: number;
      ym: number;
      x2: number;
      y2: number;
      role?: CadSketchEntityRole;
    }
  | { type: 'circle'; cx: number; cy: number; r: number; role?: CadSketchEntityRole };

/** Reference to a named point of a sketch entity (by entity index). */
export interface CadPointRef {
  entity: number;
  point: 'start' | 'end' | 'mid' | 'center';
}

/**
 * Sketch constraint (docs/plans/fusion360-editor.md § Sketch solver).
 * Dimension kinds carry a driving `value` in mm (degrees for angle);
 * `driven: true` makes a dimension reference-only — measured, never solved.
 */
export type CadConstraint =
  | { id: string; kind: 'coincident'; a: CadPointRef; b: CadPointRef }
  | { id: string; kind: 'pointOnObject'; point: CadPointRef; entity: number }
  | { id: string; kind: 'collinear'; a: number; b: number }
  | { id: string; kind: 'concentric'; a: number; b: number }
  | { id: string; kind: 'midpoint'; point: CadPointRef; entity: number }
  | { id: string; kind: 'tangent'; a: number; b: number }
  | { id: string; kind: 'equal'; a: number; b: number }
  | { id: string; kind: 'parallel'; a: number; b: number }
  | { id: string; kind: 'perpendicular'; a: number; b: number }
  | { id: string; kind: 'horizontal'; entity: number }
  | { id: string; kind: 'vertical'; entity: number }
  | { id: string; kind: 'fix'; point: CadPointRef; x: number; y: number }
  | { id: string; kind: 'symmetry'; a: CadPointRef; b: CadPointRef; axis: number }
  | {
      id: string;
      kind: 'distance';
      a: CadPointRef;
      b: CadPointRef;
      value: number;
      driven?: boolean;
    }
  | {
      id: string;
      kind: 'distanceX';
      a: CadPointRef;
      b: CadPointRef;
      value: number;
      driven?: boolean;
    }
  | {
      id: string;
      kind: 'distanceY';
      a: CadPointRef;
      b: CadPointRef;
      value: number;
      driven?: boolean;
    }
  | { id: string; kind: 'length'; entity: number; value: number; driven?: boolean }
  | { id: string; kind: 'radius'; entity: number; value: number; driven?: boolean }
  | { id: string; kind: 'diameter'; entity: number; value: number; driven?: boolean }
  | { id: string; kind: 'angle'; a: number; b: number; value: number; driven?: boolean }
  | {
      id: string;
      kind: 'pointLineDistance';
      point: CadPointRef;
      entity: number;
      value: number;
      driven?: boolean;
    };

/** Where a sketch sits (parity §3). `planeId` on the feature is the
 * legacy spelling of the construction host and still wins when set. */
export type CadSketchHost =
  | { kind: 'origin'; plane: 'XY' | 'XZ' | 'YZ' }
  | { kind: 'construction'; planeId: string }
  | { kind: 'planar-face'; face: 'top' | 'bottom'; offset: number }
  | {
      kind: 'tangent-cylinder';
      centre: [number, number];
      radius: number;
      angleDeg: number;
    };

/** Sketch point (parity §3): construction or reference. */
export interface CadSketchPoint {
  id: string;
  x: number;
  y: number;
  role: 'construction' | 'reference';
}

/** Sketch text (parity §3); explodes to stroke-font profile lines. */
export interface CadSketchText {
  id: string;
  text: string;
  x: number;
  y: number;
  height: number;
  font: string;
  bold?: boolean;
  italic?: boolean;
  align: 'left' | 'centre' | 'right';
  /** Entity index whose curve the text follows, when on a path. */
  pathEntityIndex?: number;
}

/** Included 3D geometry kept with the sketch for projection (§3). */
export interface CadSketchReference3d {
  id: string;
  kind: 'point' | 'line' | 'polyline';
  points: Array<[number, number, number]>;
}

export interface CadSketchFeature {
  id: string;
  kind: 'sketch';
  name: string;
  plane: 'XY' | 'XZ' | 'YZ';
  /** Construction-plane feature this sketch sits on (default: origin). */
  planeId?: string | undefined;
  host?: CadSketchHost;
  /** Normal flip + horizontal/vertical axis choice. */
  orientation?: { flipNormal?: boolean; swapAxes?: boolean };
  visible?: boolean;
  /** Owning component instance id; absent = root component. */
  componentId?: string;
  entities: CadSketchEntity[];
  constraints?: CadConstraint[];
  /** Show dimension annotations for this sketch (default shown). */
  showDimensions?: boolean;
  points?: CadSketchPoint[];
  texts?: CadSketchText[];
  reference3d?: CadSketchReference3d[];
}

/** Entities a constraint touches (for Jacobian sparsity + UI listing). */
export function constraintEntityIndexes(constraint: CadConstraint): number[] {
  switch (constraint.kind) {
    case 'coincident':
    case 'distance':
    case 'distanceX':
    case 'distanceY':
      return [constraint.a.entity, constraint.b.entity];
    case 'pointOnObject':
    case 'midpoint':
    case 'pointLineDistance':
      return [constraint.point.entity, constraint.entity];
    case 'fix':
      return [constraint.point.entity];
    case 'symmetry':
      return [constraint.a.entity, constraint.b.entity, constraint.axis];
    case 'horizontal':
    case 'vertical':
    case 'length':
    case 'radius':
    case 'diameter':
      return [constraint.entity];
    default:
      return [constraint.a, constraint.b];
  }
}

/** Solver diagnostics: first-class output of every sketch solve. */
export interface CadSolveResult {
  entities: CadSketchEntity[];
  status: 'fully-constrained' | 'under-constrained' | 'redundant' | 'conflicting';
  solved: boolean;
  dof: number;
  residualNorm: number;
  iterations: number;
  redundantConstraintIds: string[];
  conflictingConstraintIds: string[];
  unconstrainedEntities: number[];
  dimensionValues: Array<{ id: string; value: number }>;
}

export type CadBooleanOperation = 'new' | 'join' | 'cut' | 'intersect';
export type CadEdgeSelector = 'all' | 'vertical' | 'horizontal';
export type CadAxis = 'x' | 'y' | 'z';

/**
 * Every solid feature carries `suppressed` (timeline) and optional
 * `expressions`: field name → expression over design parameters
 * (e.g. `{ depth: 'wall * 2' }`), resolved server-side before recompute.
 */
interface CadSolidFeatureBase {
  id: string;
  name: string;
  suppressed?: boolean;
  expressions?: Record<string, string>;
  /** Owning component instance id; absent = root (parity §4). */
  componentId?: string | undefined;
}

export interface CadExtrudeFeature extends CadSolidFeatureBase {
  kind: 'extrude';
  sketchId: string;
  depth: number;
  /**
   * distance (default) | symmetric about the sketch plane | two-sided |
   * through-all (spans the current body) | to-object (to `targetZ`).
   */
  extent?: 'distance' | 'symmetric' | 'two-sided' | 'through-all' | 'to-object';
  /** Second-side depth for two-sided extents. */
  depth2?: number;
  /** Target plane height for to-object extents (world Z of the face). */
  targetZ?: number;
  /** Thin-wall extrude: wall thickness instead of a filled profile. */
  thinWall?: number;
  thinSide?: 'inside' | 'outside' | 'both';
  /** Draft/taper angle: degrees; positive tapers vertical faces inward going up. */
  taperAngle?: number;
  operation: CadBooleanOperation;
}

export interface CadRevolveFeature extends CadSolidFeatureBase {
  kind: 'revolve';
  sketchId: string;
  /** Sketch-plane axis through the origin the profile revolves about. */
  axis: 'x' | 'y';
  angle: number;
  /** Revolve symmetric about the sketch plane instead of one-sided. */
  symmetric?: boolean;
  operation: CadBooleanOperation;
}

/**
 * Primitive centred on `origin`. Size semantics: box [dx, dy, dz],
 * cylinder [radius, height], sphere [radius], cone [bottom radius,
 * top radius, height], torus [major radius, minor radius]. Cylinder,
 * cone and torus axes are Z.
 */
export interface CadPrimitiveFeature extends CadSolidFeatureBase {
  kind: 'primitive';
  shape: 'box' | 'cylinder' | 'sphere' | 'cone' | 'torus';
  size: [number, number, number];
  origin: [number, number, number];
  operation: CadBooleanOperation;
}

export type CadFilletMode = 'constant' | 'variable' | 'chord' | 'face' | 'full-round';
export type CadChamferMode = 'equal' | 'two-distance' | 'distance-angle';
export type CadFaceSet = 'top' | 'bottom' | 'side';

export interface CadFilletStation {
  /** Position along the edge, 0..1. */
  at: number;
  radius: number;
}

export interface CadFilletFeature extends CadSolidFeatureBase {
  kind: 'fillet';
  radius: number;
  edges: CadEdgeSelector;
  /** Dress-up depth (slice 29); absent = constant. */
  mode?: CadFilletMode;
  /** End radius for variable mode (linear law radius → radiusEnd). */
  radiusEnd?: number;
  /** Variable-radius stations; overrides the linear law when present. */
  stations?: CadFilletStation[];
  /** Chord mode: chord between tangent points; radius is resolved. */
  chordLength?: number;
  /** Chord mode dihedral angle in degrees (default 90). */
  dihedralDeg?: number;
  /** Face / full-round mode: which face set's rim edges are filleted. */
  faceSet?: CadFaceSet;
  /** Corner setback: end fraction (0..0.45) tapering to setbackRadius. */
  cornerSetback?: number;
  setbackRadius?: number;
  /** Expand selection along tangent-continuous edges. */
  tangentChain?: boolean;
  continuity?: 'tangent' | 'curvature';
}

export interface CadChamferFeature extends CadSolidFeatureBase {
  kind: 'chamfer';
  distance: number;
  /** Second distance for asymmetric (distance-distance) chamfers. */
  distance2?: number;
  edges: CadEdgeSelector;
  /** Dress-up depth (slice 29); absent = equal / legacy two-distance. */
  mode?: CadChamferMode;
  /** Distance-angle mode angle in degrees; d2 = d·tan(angle). */
  angleDeg?: number;
  /** Swap the two distances (which face gets the larger setback). */
  flip?: boolean;
  tangentChain?: boolean;
}

export interface CadShellFeature extends CadSolidFeatureBase {
  kind: 'shell';
  thickness: number;
  direction?: 'inside' | 'outside';
  openFaces: 'top' | 'bottom' | 'top-bottom' | 'none';
}

export interface CadDraftFeature extends CadSolidFeatureBase {
  kind: 'draft';
  /** Degrees; positive tapers vertical/side faces inward going up along the pull. */
  angle: number;
  /** Pull direction axis (slice 31; default z). */
  pullAxis?: CadAxis | undefined;
  /** Reverse the pull direction. */
  flip?: boolean | undefined;
  /** Parting/neutral plane coordinate along the pull axis
   * (default: bbox minimum on that axis). */
  partingOffset?: number | undefined;
  /** Split-face draft: both sides drafted from the parting plane. */
  split?: boolean | undefined;
  /** Second-side angle for split draft (default = angle). */
  angle2?: number | undefined;
}

/** Thread specification (parity §4): standard + catalogue size. */
export interface CadThreadSpec {
  standard: 'iso-metric' | 'unc' | 'unf' | 'bsp' | 'npt';
  size: string;
  class?: string | undefined;
  handedness?: 'right' | 'left' | undefined;
  modelled?: boolean | undefined;
}

/** Hole drilled down from the body's top plane at `position` (x, y). */
export interface CadHoleFeature extends CadSolidFeatureBase {
  kind: 'hole';
  position: [number, number];
  diameter: number;
  depth: number;
  throughAll?: boolean;
  holeType: 'simple' | 'counterbore' | 'countersink' | 'spotface';
  counterboreDiameter?: number;
  counterboreDepth?: number;
  countersinkDiameter?: number;
  countersinkAngle?: number;
  drillPointAngle?: number;
  /** Fit derivation for the cut diameter (parity §4). */
  fit?: 'none' | 'clearance' | 'tapped' | 'threaded' | undefined;
  clearanceGrade?: 'close' | 'normal' | 'free' | undefined;
  thread?: CadThreadSpec | undefined;
  depthType?: 'distance' | 'through-all' | 'to-object' | undefined;
  /** World Z the hole bottom stops at for to-object depth. */
  targetZ?: number | undefined;
  /** Extra centres from sketch-point placement. */
  placements?: Array<[number, number]> | undefined;
  /** Centres on a reference circle (concentric placement). */
  concentric?: { centre: [number, number]; radius: number; count: number } | undefined;
  /** Server-stamped at recompute (fit/placement resolution). */
  resolvedDiameter?: number | undefined;
  resolvedCentres?: Array<[number, number]> | undefined;
  resolvedDepthType?: 'distance' | 'through-all' | 'to-object' | undefined;
}

/** Thread on the vertical cylindrical surface at `position` (§4). */
export interface CadThreadFeature extends CadSolidFeatureBase {
  kind: 'thread';
  position: [number, number];
  mode: 'cosmetic' | 'modelled';
  internal: boolean;
  thread: CadThreadSpec;
  lengthType: 'full' | 'partial';
  /** Partial thread length from `offset` below the top face. */
  length?: number | undefined;
  offset?: number | undefined;
  /** Server-stamped at recompute (catalogue resolution). */
  resolvedNominal?: number | undefined;
  resolvedPitch?: number | undefined;
  resolvedMinor?: number | undefined;
}

export type CadPatternTargetType = 'feature' | 'body' | 'component';
export type CadPatternComputeType = 'optimised' | 'identical' | 'adjust';
export type CadMirrorFace = 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right';

export interface CadMirrorFeature extends CadSolidFeatureBase {
  kind: 'mirror';
  plane: 'XY' | 'XZ' | 'YZ';
  offset: number;
  operation: CadBooleanOperation;
  /** Arbitrary mirror plane (wins over plane/offset when both set). */
  planePoint?: [number, number, number] | undefined;
  planeNormal?: [number, number, number] | undefined;
  /** Mirror about the body's planar extreme face on this side. */
  face?: CadMirrorFace | undefined;
  targetType?: CadPatternTargetType | undefined;
}

export interface CadPatternFeature extends CadSolidFeatureBase {
  kind: 'pattern';
  patternType: 'rectangular' | 'circular' | 'path';
  /** Rectangular: instances per direction and spacing per direction. */
  counts?: [number, number, number];
  spacing?: [number, number, number] | undefined;
  /** Circular/path: instance count, total angle (degrees), axis through origin. */
  count?: number | undefined;
  totalAngle?: number;
  axis?: CadAxis;
  /** Linear instance indexes (0 = original) to omit. */
  suppressedInstances?: number[];
  /** spacing = per-step distance; extent = total span (rectangular
   * per direction in `extent`, path arc length in `pathExtent`). */
  spacingType?: 'spacing' | 'extent' | undefined;
  extent?: [number, number, number] | undefined;
  /** Rectangular direction vectors (default +X, +Y; third count +Z). */
  directions?: [[number, number, number], [number, number, number]] | undefined;
  /** Path pattern polyline + per-step arc-length spacing. */
  path?: Array<[number, number, number]> | undefined;
  pathSpacing?: number | undefined;
  pathExtent?: number | undefined;
  orientation?: 'tangent' | 'fixed' | undefined;
  targetType?: CadPatternTargetType | undefined;
  computeType?: CadPatternComputeType | undefined;
}

export interface CadScaleFeature extends CadSolidFeatureBase {
  kind: 'scale';
  factors: [number, number, number];
  origin: [number, number, number];
}

export interface CadMoveFeature extends CadSolidFeatureBase {
  kind: 'move';
  translation: [number, number, number];
  rotationAxis?: CadAxis;
  rotationAngle?: number;
  /** Keep the original body and fuse the moved copy. */
  copy?: boolean;
  /** Point-to-point move (slice 31): translation = to − from. */
  fromPoint?: [number, number, number] | undefined;
  toPoint?: [number, number, number] | undefined;
  /** Centre of rotation (default origin). */
  rotationPoint?: [number, number, number] | undefined;
}

export type CadCombineOperation = 'join' | 'cut' | 'intersect';
export type CadToolShape = 'box' | 'cylinder' | 'sphere' | 'cone' | 'torus';

/** Boolean combine against a primitive tool body (slice 31). */
export interface CadCombineFeature extends CadSolidFeatureBase {
  kind: 'combine';
  operation: CadCombineOperation;
  toolShape: CadToolShape;
  /** Same size semantics as CadPrimitiveFeature. */
  toolSize: [number, number, number];
  toolOrigin: [number, number, number];
  /** Keep the tool as a separate solid in a compound. */
  keepTool?: boolean | undefined;
}

export type CadAlignFace = 'min' | 'max' | 'centre';

/** Align a bbox face/centre onto a target coordinate (slice 31). */
export interface CadAlignFeature extends CadSolidFeatureBase {
  kind: 'align';
  axis: CadAxis;
  face: CadAlignFace;
  target: number;
}

/** Sweep: closed sketch profile swept along a 3D polyline path. The
 * profile face is translated so the sketch origin sits at path[0]. */
export interface CadSweepFeature extends CadSolidFeatureBase {
  kind: 'sweep';
  sketchId: string;
  path: Array<[number, number, number]>;
  operation: CadBooleanOperation;
}

/** Loft through sketch-profile sections placed at heights along Z,
 * each optionally scaled about the origin. */
export interface CadLoftFeature extends CadSolidFeatureBase {
  kind: 'loft';
  sections: Array<{ sketchId: string; z: number; scale?: number | undefined }>;
  /** Ruled (straight) surface between sections instead of smooth. */
  ruled?: boolean;
  operation: CadBooleanOperation;
}

/** Coil (helix sweep) about the Z axis through `origin`. */
export interface CadCoilFeature extends CadSolidFeatureBase {
  kind: 'coil';
  /** Centreline radius at the base; `endRadius` tapers it. */
  radius: number;
  endRadius?: number;
  height: number;
  revolutions: number;
  sectionDiameter: number;
  sectionShape?: 'circle' | 'square';
  handedness?: 'right' | 'left';
  origin: [number, number, number];
  operation: CadBooleanOperation;
}

/** Pipe: circular section swept along a 3D polyline path. */
export interface CadPipeFeature extends CadSolidFeatureBase {
  kind: 'pipe';
  path: Array<[number, number, number]>;
  diameter: number;
  /** Wall thickness; 0/omitted = solid. */
  hollowThickness?: number;
  operation: CadBooleanOperation;
}

/** Split the body by an origin plane; keep both sides or one side. */
export interface CadSplitFeature extends CadSolidFeatureBase {
  kind: 'split';
  plane: 'XY' | 'XZ' | 'YZ';
  offset: number;
  keep: 'both' | 'positive' | 'negative';
}

/**
 * Construction (reference) geometry: timeline features that carry no
 * solid. Planes host sketches (`planeId`); all three kinds are returned
 * in the recompute result for display and agent inspection.
 */
export interface CadConstructionPlaneFeature extends CadSolidFeatureBase {
  kind: 'constructionPlane';
  mode: 'offset' | 'angle' | 'three-points' | 'midplane';
  basePlane: 'XY' | 'XZ' | 'YZ';
  /** Offset along the base-plane normal (midplane: first face offset). */
  offset: number;
  /** Midplane: second face offset; the plane sits halfway between. */
  offset2?: number;
  /** Angle mode: degrees about `rotationAxis` through the offset origin. */
  angle?: number;
  rotationAxis?: CadAxis;
  /** Three-points mode: origin, X-direction point, in-plane point. */
  points?: [[number, number, number], [number, number, number], [number, number, number]];
  visible?: boolean;
}

export interface CadConstructionAxisFeature extends CadSolidFeatureBase {
  kind: 'constructionAxis';
  mode: 'two-points' | 'origin' | 'direction';
  origin: [number, number, number];
  /** Two-points mode: second point. Direction mode: direction vector. */
  end?: [number, number, number];
  /** Origin mode: which origin axis. */
  axis?: CadAxis;
  visible?: boolean;
}

export interface CadConstructionPointFeature extends CadSolidFeatureBase {
  kind: 'constructionPoint';
  position: [number, number, number];
  visible?: boolean;
}

/** Surface (sheet) features: zero-thickness bodies until thickened. */
export interface CadSurfaceExtrudeFeature extends CadSolidFeatureBase {
  kind: 'surfaceExtrude';
  sketchId: string;
  depth: number;
  operation: CadBooleanOperation;
}

export interface CadSurfaceRevolveFeature extends CadSolidFeatureBase {
  kind: 'surfaceRevolve';
  sketchId: string;
  axis: 'x' | 'y';
  angle: number;
  operation: CadBooleanOperation;
}

export interface CadSurfaceLoftFeature extends CadSolidFeatureBase {
  kind: 'surfaceLoft';
  sections: Array<{ sketchId: string; z: number; scale?: number | undefined }>;
  ruled?: boolean;
  operation: CadBooleanOperation;
}

/**
 * Patch edge continuity: slice-32 per-segment conditions use
 * g0/g1/g2; the earlier sketch patch records a single
 * free/tangent/curvature intent. Both vocabularies are stored.
 */
export type CadPatchEdgeCondition = 'g0' | 'g1' | 'g2' | 'free' | 'tangent' | 'curvature';
/** Patch edge continuity condition: legacy names + slice-32 G-continuity. */
export type CadPatchEdgeCondition = 'free' | 'tangent' | 'curvature' | 'g0' | 'g1' | 'g2';
export type CadTrimTool = 'curve' | 'sketch' | 'face' | 'plane';
export type CadTrimKeepSide = 'inside' | 'outside' | 'both';
export type CadExtendType = 'natural' | 'linear';
export type CadExtendEdge = 'north' | 'south' | 'east' | 'west';
export type CadRuledDirectionType = 'normal' | 'tangent' | 'sweep';
export type CadSurfaceKeep = 'positive' | 'negative' | 'both';
export type CadSurfaceExtensionType = 'natural' | 'linear';
export type CadExtendType = CadSurfaceExtensionType;
export type CadTrimTool = 'curve' | 'sketch' | 'face' | 'plane';
export type CadTrimKeepSide = 'inside' | 'outside' | 'both';
/** Patch edge continuity: depth vocabulary (free/tangent/curvature)
 * and creation vocabulary (g0/g1/g2) from the parallel slice-32
 * implementations; both are live in the engines and panel. */
export type CadExtendEdge = 'north' | 'south' | 'east' | 'west';

/** Surface sweep: profile sketch swept along a 3D path as a sheet. */
export interface CadSurfaceSweepFeature extends CadSolidFeatureBase {
  kind: 'surfaceSweep';
  sketchId: string;
  path: Array<[number, number, number]>;
  /** Guide rails: profile scale at path end relative to start. */
  railScale?: number | undefined;
  operation: CadBooleanOperation;
}

/**
 * Sweep surface with rails (parity §5, slice 32): open profile swept
 * along `path`; the first rail pins the profile end and the second
 * rail pins the profile start at every path station.
 */
export interface CadSweepSurfaceFeature extends CadSolidFeatureBase {
  kind: 'sweepSurface';
  profile?: Array<[number, number, number]> | undefined;
  sketchId?: string | undefined;
  path?: Array<[number, number, number]> | undefined;
  rails?: Array<Array<[number, number, number]>> | undefined;
  orientation?: 'tangent' | 'fixed' | undefined;
  operation: CadBooleanOperation;
}

/**
 * Patch: face filling a closed sketch profile at height `z`.
 * Patch: planar face filling a closed sketch profile at height `z`.
 * Guide points dome the patch through an internal section;
 * edgeCondition records the boundary continuity intent (§5).
 * With `boundary` set (slice 32) the patch instead fills that closed
 * loop; `edgeConditions` are per boundary segment, `guides` /
 * `guidePoints` are internal curves/points the surface passes
 * through. Legacy sketch patch unchanged when `boundary` is absent.
 */
export interface CadPatchFeature extends CadSolidFeatureBase {
  kind: 'patch';
  /** Legacy sketch patch: closed sketch profile at height `z`. */
  sketchId?: string | undefined;
  z?: number | undefined;
  edgeCondition?: CadPatchEdgeCondition | undefined;
  guidePoints?: Array<[number, number, number]> | undefined;
  /**
   * Slice 32: with `boundary` set the patch instead fills that closed
   * loop; `edgeConditions` are per boundary segment, `guides` /
   * `guidePoints` are internal curves/points the surface passes
   * through. Legacy sketch patch unchanged when `boundary` is absent.
   */
  boundary?: Array<[number, number, number]> | undefined;
  edgeConditions?: CadPatchEdgeCondition[] | undefined;
  guides?: Array<Array<[number, number, number]>> | undefined;
  /** Slice 32: closed boundary loop filled instead of the sketch profile. */
  /** Per-boundary-segment continuity conditions. */
  /** Internal guide curves the surface passes through. */
  operation: CadBooleanOperation;
}

/**
 * Sweep surface with rails (parity §5, slice 32): open profile swept
 * along `path`; the first rail pins the profile end and the second
 * rail pins the profile start at every path station.
 */
export interface CadSweepSurfaceFeature extends CadSolidFeatureBase {
  kind: 'sweepSurface';
  profile?: Array<[number, number, number]> | undefined;
  sketchId?: string | undefined;
  path: Array<[number, number, number]>;
  rails?: Array<Array<[number, number, number]>> | undefined;
  orientation?: 'tangent' | 'fixed' | undefined;
  operation: CadBooleanOperation;
  boundary?: Array<[number, number, number]> | undefined;
  edgeConditions?: CadPatchEdgeCondition[] | undefined;
  guides?: Array<Array<[number, number, number]>> | undefined;
}

/**
 * Sweep surface with rails (parity §5, slice 32): open profile swept
 * along `path`; the first rail pins the profile end and the second
 * rail pins the profile start at every path station.
 */
export interface CadSweepSurfaceFeature extends CadSolidFeatureBase {
  kind: 'sweepSurface';
  profile?: Array<[number, number, number]> | undefined;
  sketchId?: string | undefined;
  path: Array<[number, number, number]>;
  rails?: Array<Array<[number, number, number]>> | undefined;
  orientation?: 'tangent' | 'fixed' | undefined;
  operation: CadBooleanOperation;
}

/** Ruled surface between two section sketches (§5), or between two
 * edge polylines (slice 32 creation model: edgeA/edgeB). */
export interface CadRuledSurfaceFeature extends CadSolidFeatureBase {
  kind: 'ruledSurface';
  /** Section-sketch form. */
  sections?: Array<{ sketchId: string; z: number; scale?: number | undefined }> | undefined;
  /** Slice-32 edge-polyline form. */
  edgeA?: Array<[number, number, number]> | undefined;
  edgeB?: Array<[number, number, number]> | undefined;
  directionType?: CadRuledDirectionType | undefined;
  /** Slice 32: ruled surface between two edge polylines. */
  /** Ruled surface between two edge polylines (parity §5, slice 32). */
  /** Sweep direction / tangent correspondence shift (0..1). */
  direction?: [number, number, number] | undefined;
  distance?: number | undefined;
  tangentShift?: number | undefined;
  operation: CadBooleanOperation;
}

/** Trim the sheet body by an origin plane, keeping one/both sides
 * (depth model), or by curve/sketch/face/plane tool (slice 32
 * creation model: tool/keepSide/...). */
export interface CadTrimSurfaceFeature extends CadSolidFeatureBase {
  kind: 'trimSurface';
  /** Origin-plane form. */
  plane?: 'XY' | 'XZ' | 'YZ' | undefined;
  offset?: number | undefined;
  keep?: CadSurfaceKeep | undefined;
  /** Slice-32 tool form: trim by curve/sketch/face/plane. */
  /** Slice 32: trim the current sheet by curve/sketch/face/plane. */
  /** Trim the current sheet by curve/sketch/face/plane (parity §5). */
  tool?: CadTrimTool | undefined;
  keepSide?: CadTrimKeepSide | undefined;
  /** Closed loop for the curve tool. */
  curve?: Array<[number, number, number]> | undefined;
  sketchId?: string | undefined;
  z?: number | undefined;
  face?: 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right' | undefined;
  face?: CadMirrorFace | undefined;
  planePoint?: [number, number, number] | undefined;
  planeNormal?: [number, number, number] | undefined;
}

/** Untrim: restore the boundary before the named trim (parity §5). */
export interface CadUntrimSurfaceFeature extends CadSolidFeatureBase {
  kind: 'untrimSurface';
  targetFeatureId: string;
}

/** Extend the sheet boundary by `distance` (§5), or from a named
 * boundary edge / edge polyline, optionally to a target point
 * (slice 32 creation model). */
export interface CadExtendSurfaceFeature extends CadSolidFeatureBase {
  kind: 'extendSurface';
  distance?: number | undefined;
  extensionType?: CadSurfaceExtensionType | undefined;
  /** Slice-32 edge form: extend from a named boundary edge. */
  edge?: CadExtendEdge | undefined;
  edgePoints?: Array<[number, number, number]> | undefined;
  direction?: [number, number, number] | undefined;
  /** Extend until the edge reaches this point's projection. */
  toPoint?: [number, number, number] | undefined;
}

/** Untrim: restore the boundary before the named trim (parity §5). */
export interface CadUntrimSurfaceFeature extends CadSolidFeatureBase {
  kind: 'untrimSurface';
  targetFeatureId: string;
  extensionType?: CadExtendType | undefined;
  /** Slice 32: extend the current sheet from a boundary edge. */
  /** Extend the current sheet from a boundary edge (parity §5). */
}

/** Fillet shared edges of a stitched sheet body (§5). */
export interface CadSurfaceFilletFeature extends CadSolidFeatureBase {
  kind: 'surfaceFillet';
  radius: number;
}

/** Chamfer shared edges of a stitched sheet body (§5). */
export interface CadSurfaceChamferFeature extends CadSolidFeatureBase {
  kind: 'surfaceChamfer';
  distance: number;
}

/** Split the sheet body by an origin plane, both sides kept. */
export interface CadSplitSurfaceFeature extends CadSolidFeatureBase {
  kind: 'splitSurface';
  plane: 'XY' | 'XZ' | 'YZ';
  offset: number;
}

export type CadFormPrimitive =
  'box' | 'cylinder' | 'sphere' | 'torus' | 'quadball' | 'plane' | 'pipe';
export type CadFormDisplayMode = 'smooth' | 'box' | 'smoothBox';
export type CadFormSelectionMode = 'face' | 'edge' | 'vertex';
export type CadFormConvertTarget = 'solid' | 'surface';

/**
 * One edit-form operation (parity §6). Operations replay in order on
 * the primitive control net; reopening the feature appends more.
 */
export type CadFormOperation =
  | {
      op: 'edit';
      selection: number[];
      selectionMode?: CadFormSelectionMode | undefined;
      translation?: [number, number, number] | undefined;
      rotationAxis?: CadAxis | undefined;
      rotationAngle?: number | undefined;
      scale?: [number, number, number] | undefined;
      /** Soft-modification falloff radius (mm); 0 = hard selection. */
      falloffRadius?: number | undefined;
    }
  | { op: 'insertEdge'; edge: [number, number] }
  | { op: 'insertPoint'; face: number; u?: number | undefined; v?: number | undefined }
  | { op: 'subdivide'; faces?: number[] | undefined }
  | { op: 'bridge'; a: number[]; b: number[] }
  | { op: 'fillHole'; loop?: number[] | undefined }
  | { op: 'crease'; edges: Array<[number, number]>; creased?: boolean | undefined }
  | { op: 'weld'; vertices: number[] }
  | { op: 'mergeEdges'; a: [number, number]; b: [number, number] }
  | {
      op: 'symmetry';
      plane?: 'XY' | 'XZ' | 'YZ' | undefined;
      offset?: number | undefined;
      clear?: boolean | undefined;
    }
  | { op: 'circularSymmetry'; axis?: CadAxis | undefined; count: number }
  | {
      op: 'thicken';
      thickness: number;
      direction?: 'inside' | 'outside' | 'both' | undefined;
    }
  | {
      op: 'pull';
      referencePoints: Array<[number, number, number]>;
      strength?: number | undefined;
    }
  | { op: 'convert'; target: CadFormConvertTarget };

/**
 * Form body (T-spline sculpting, parity §6): primitive control net
 * plus replayed edit operations. `sourceFace` seeds the net from the
 * current body's top/bottom face instead of the primitive (B-rep →
 * form). Finish-form conversion is the `convert` operation / the
 * kernel solid-vs-surface result.
 */
export interface CadFormFeature extends CadSolidFeatureBase {
  kind: 'form';
  /** Primitive control-net model. */
  /** Operations model: primitive control net + replayed operations. */
  primitive?: CadFormPrimitive | undefined;
  size?: [number, number, number] | undefined;
  origin?: [number, number, number] | undefined;
  segments?: [number, number] | undefined;
  sourceFace?: 'top' | 'bottom' | undefined;
  displayMode?: CadFormDisplayMode | undefined;
  selectionMode?: CadFormSelectionMode | undefined;
  operations?: CadFormOperation[] | undefined;
  /**
   * Stored-body model: one timeline entry per sculpt session;
   * editing it reopens the control net, finish converts to
   * solid/surface B-rep.
   */
  /** Stored control net (sculpt-session form); finish converts to B-rep. */
  /** Body model: stored editable control net; editing it reopens
   * the sculpt session, finish converts to solid/surface B-rep. */
  body?: CadFormBody | undefined;
  finish?: 'solid' | 'surface' | undefined;
  thickenMm?: number | undefined;
  thickenDirection?: 'inside' | 'outside' | 'both' | undefined;
  subdivision?: number | undefined;
  operation: CadBooleanOperation;
}

export interface CadOffsetSurfaceFeature extends CadSolidFeatureBase {
  kind: 'offsetSurface';
  distance: number;
  flip?: boolean | undefined;
}

export interface CadReverseNormalFeature extends CadSolidFeatureBase {
  kind: 'reverseNormal';
}

export interface CadStitchFeature extends CadSolidFeatureBase {
  kind: 'stitch';
  tolerance: number;
}

export interface CadUnstitchFeature extends CadSolidFeatureBase {
  kind: 'unstitch';
}

/** Thicken the current sheet body into a solid. */
export interface CadThickenFeature extends CadSolidFeatureBase {
  kind: 'thicken';
  thickness: number;
  side?: 'inside' | 'outside' | 'both';
}

export type CadFormSymmetry =
  | { kind: 'mirror'; plane: 'XY' | 'XZ' | 'YZ' }
  | { kind: 'circular'; axis: CadAxis; count: number };

/**
 * Form (T-spline) body (parity §6): quad-dominant control net.
 * `creases` are vertex-index pairs kept sharp under subdivision;
 * `symmetry` copies are expanded at resolve/kernel time, so the
 * stored net is the editable sector only.
 */
export interface CadFormBody {
  vertices: Array<[number, number, number]>;
  faces: number[][];
  creases?: Array<[number, number]> | undefined;
  symmetry?: CadFormSymmetry | null | undefined;
  displayMode?: CadFormDisplayMode | undefined;
}

/** Rib/web: sketch profile(s) given wall thickness, extruded `depth`. */
export interface CadRibFeature extends CadSolidFeatureBase {
  kind: 'rib';
  sketchId: string;
  ribType?: 'rib' | 'web';
  thickness: number;
  depth: number;
  operation: CadBooleanOperation;
}

/** Offset (press-pull) a planar top/bottom face along its normal. */
export interface CadOffsetFaceFeature extends CadSolidFeatureBase {
  kind: 'offsetFace';
  face: 'top' | 'bottom';
  distance: number;
}

/** Replace a planar top/bottom face with the plane at `targetZ`. */
export interface CadReplaceFaceFeature extends CadSolidFeatureBase {
  kind: 'replaceFace';
  face: 'top' | 'bottom';
  targetZ: number;
}

/** Split faces where an origin plane crosses the body (volume kept). */
export interface CadSplitFaceFeature extends CadSolidFeatureBase {
  kind: 'splitFace';
  plane: 'XY' | 'XZ' | 'YZ';
  offset: number;
}

/**
 * Sheet-metal rule (parity §7): the design-wide defaults every sheet
 * feature reads. Feature fields override rule fields; both fall back to
 * 2 mm steel defaults in the kernel and the flat-pattern engine.
 */
export interface CadSheetMetalRule {
  name: string;
  material: string;
  /** Sheet thickness (mm). */
  thickness: number;
  /** Inside bend radius (mm). */
  bendRadius: number;
  /** Neutral-axis position as a fraction of thickness (0..1). */
  kFactor: number;
  reliefShape: 'rectangular' | 'round' | 'tear';
  /** Corner-relief width inset from each flange end (mm). */
  reliefWidth: number;
  /** Corner-relief depth into the base (mm). */
  reliefDepth: number;
  /** Material density (g/cm³) for flat-pattern mass. */
  density: number;
}

export type CadSheetEdge = 'north' | 'south' | 'east' | 'west';
export type CadBendPosition = 'inside' | 'outside' | 'tangent';

/** Base flange: closed sketch profile given rule thickness. */
export interface CadFlangeFeature extends CadSolidFeatureBase {
  kind: 'flange';
  sketchId: string;
  thickness?: number;
  operation: CadBooleanOperation;
}

/**
 * Edge flange: bend one or more straight base edges up (or to `angle`
 * degrees from the base plane). `height` is the flange height above the
 * base top surface at 90° (straight leg = height − bend radius).
 * Bend position: inside = flange outer face flush with the base edge,
 * outside = flange inner face flush with the base edge, tangent = the
 * bend tangent line sits on the base edge.
 */
export interface CadEdgeFlangeFeature extends CadSolidFeatureBase {
  kind: 'edgeFlange';
  edges: CadSheetEdge[];
  height: number;
  angle?: number;
  bendRadius?: number;
  thickness?: number;
  bendPosition?: CadBendPosition;
  reliefWidth?: number;
  cornerTreatment?: 'miter' | 'overlap';
}

/** Hem: fold an edge back over the base (closed/open/teardrop/rolled). */
export interface CadHemFeature extends CadSolidFeatureBase {
  kind: 'hem';
  edge: CadSheetEdge;
  hemType: 'closed' | 'open' | 'teardrop' | 'rolled';
  /** Returned leg length beyond the bend (mm). */
  length: number;
  bendRadius?: number;
  thickness?: number;
  reliefWidth?: number;
}

/**
 * Contour flange: an open cross-section profile (points in
 * outward/up coordinates relative to the base edge top corner) swept
 * along one straight edge, given rule thickness.
 */
export interface CadContourFlangeFeature extends CadSolidFeatureBase {
  kind: 'contourFlange';
  edge: CadSheetEdge;
  profile: Array<[number, number]>;
  thickness?: number;
  reliefWidth?: number;
}

/**
 * Bend an existing flat region: `distanceFromEdge` is the flat-state
 * distance from the named edge to the bend tangent line; the leg
 * straight length is that distance minus the bend allowance.
 */
export interface CadBendFeature extends CadSolidFeatureBase {
  kind: 'bend';
  edge: CadSheetEdge;
  distanceFromEdge: number;
  angle?: number;
  bendRadius?: number;
  thickness?: number;
  reliefWidth?: number;
}

/** Sheet-aware punch through the base (circle / slot / rectangle). */
export interface CadPunchFeature extends CadSolidFeatureBase {
  kind: 'punch';
  shape: 'circle' | 'slot' | 'rectangle';
  position: [number, number];
  /** Circle diameter, or slot/rectangle width (x) — see `size`. */
  diameter: number;
  /** Slot/rectangle length (y); defaults to `diameter`. */
  size?: number;
  cornerRadius?: number;
}

/**
 * Unfold: replace the folded sheet body with its flat-pattern blank
 * (all bends flattened). Suppress the feature to refold.
 */
export interface CadUnfoldFeature extends CadSolidFeatureBase {
  kind: 'unfold';
}

/** Imported geometry as an editable base feature (parity §1).
 * STEP/IGES keep source bytes (kernel re-reads on recompute); mesh
 * formats keep healed, unit-scaled triangles as binary base64
 * (Float32 positions, Uint32 indices). */
export interface CadImportFeature extends CadSolidFeatureBase {
  kind: 'import';
  format: 'step' | 'iges' | 'stl' | 'obj' | 'ply' | '3mf';
  sourceName: string;
  dataBase64?: string;
  mesh?: { positionsBase64: string; indicesBase64: string; triangles: number };
  bodies?: Array<{
    name: string;
    color?: string;
    material?: string;
    triangleStart: number;
    triangleCount: number;
  }>;
  operation: CadBooleanOperation;
  /** Source-unit → mm scale applied at import. */
  unitScale: number;
  healed?: boolean;
  stitchToleranceMm?: number;
}

export type CadSolidFeature =
  | CadExtrudeFeature
  | CadRevolveFeature
  | CadPrimitiveFeature
  | CadFilletFeature
  | CadChamferFeature
  | CadShellFeature
  | CadDraftFeature
  | CadHoleFeature
  | CadThreadFeature
  | CadMirrorFeature
  | CadPatternFeature
  | CadScaleFeature
  | CadMoveFeature
  | CadCombineFeature
  | CadAlignFeature
  | CadSweepFeature
  | CadLoftFeature
  | CadCoilFeature
  | CadPipeFeature
  | CadSplitFeature
  | CadConstructionPlaneFeature
  | CadConstructionAxisFeature
  | CadConstructionPointFeature
  | CadSurfaceExtrudeFeature
  | CadSurfaceRevolveFeature
  | CadSurfaceLoftFeature
  | CadSurfaceSweepFeature
  | CadSweepSurfaceFeature
  | CadPatchFeature
  | CadSweepSurfaceFeature
  | CadRuledSurfaceFeature
  | CadTrimSurfaceFeature
  | CadUntrimSurfaceFeature
  | CadExtendSurfaceFeature
  | CadUntrimSurfaceFeature
  | CadSurfaceFilletFeature
  | CadSurfaceChamferFeature
  | CadSplitSurfaceFeature
  | CadFormFeature
  | CadOffsetSurfaceFeature
  | CadReverseNormalFeature
  | CadStitchFeature
  | CadUnstitchFeature
  | CadThickenFeature
  | CadRibFeature
  | CadOffsetFaceFeature
  | CadReplaceFaceFeature
  | CadSplitFaceFeature
  | CadFlangeFeature
  | CadEdgeFlangeFeature
  | CadHemFeature
  | CadContourFlangeFeature
  | CadBendFeature
  | CadPunchFeature
  | CadUnfoldFeature
  | CadImportFeature;

/** Resolved reference geometry returned by every recompute. */
export interface CadReferenceGeometry {
  id: string;
  kind: 'constructionPlane' | 'constructionAxis' | 'constructionPoint';
  name: string;
  origin: [number, number, number];
  normal?: [number, number, number] | undefined;
  xAxis?: [number, number, number];
  yAxis?: [number, number, number];
  direction?: [number, number, number];
  visible: boolean;
}

export type CadFeature = CadSketchFeature | CadSolidFeature;

export type CadParameterUnit = 'mm' | 'cm' | 'm' | 'in' | 'deg' | 'unitless';

/**
 * User parameter (parity §9): name, value, unit, comment, favourite.
 * `value` is expressed in `unit` (length units convert to mm at
 * recompute); an `expression` evaluates in canonical units (mm/deg,
 * unit suffixes inside the expression convert) and wins over `value`.
 */
export interface CadParameter {
  name: string;
  value: number;
  expression?: string | undefined;
  comment?: string | undefined;
  unit?: CadParameterUnit | undefined;
  favourite?: boolean | undefined;
  /** Owning component instance id; absent = root (parity §9 filter). */
  componentId?: string | undefined;
  /** Linked spreadsheet cell, synced server-side (parity §9). */
  link?: { source: string; cell: string } | undefined;
}

/** Capture-position timeline entry (parity §9). */
export interface CadCapturedPosition {
  id: string;
  name: string;
  instanceId: string;
  transform: CadTransform;
  /** Timeline index the capture sits at (features before it). */
  atIndex: number;
}

/** Base feature from imported geometry (parity §9). */
export interface CadBaseFeature {
  id: string;
  name: string;
  source: string;
  format: string;
}

/** Named, collapsible timeline group (parity §9). */
export interface CadFeatureGroup {
  id: string;
  name: string;
  featureIds: string[];
  collapsed?: boolean | undefined;
}

/**
 * Configuration variant (parity §9): a row of the design table.
 * Applying the active configuration overrides parameter values,
 * forces listed features suppressed, and swaps component definitions
 * per instance — a recompute input, never a document fork.
 */
export interface CadConfiguration {
  id: string;
  name: string;
  partNumber?: string | undefined;
  parameterValues?: Record<string, number> | undefined;
  suppressedFeatureIds?: string[] | undefined;
  componentChoices?: Record<string, string> | undefined;
  /** Material/appearance variant (parity §10, applied at recompute). */
  materialId?: string | undefined;
  appearanceId?: string | undefined;
}

/**
 * Physical material (parity §10). Density g/cm³, strengths MPa,
 * Young's modulus GPa, thermal conductivity W/(m·K), expansion
 * µm/(m·K). `appearanceId` is the synced appearance used when the
 * design's appearance-follows-material option is on.
 */
export interface CadPhysicalMaterial {
  id: string;
  name: string;
  category: string;
  density: number;
  yieldStrength: number;
  ultimateStrength: number;
  youngsModulus: number;
  poissonRatio: number;
  thermalConductivity: number;
  thermalExpansion: number;
  specificHeat?: number | undefined;
  appearanceId?: string | undefined;
  custom?: boolean | undefined;
}

/** Surface appearance (parity §10): PBR colour/roughness/metalness. */
export interface CadAppearance {
  id: string;
  name: string;
  category: string;
  /** sRGB hex `#rrggbb`. */
  color: string;
  roughness: number;
  metalness: number;
  reflectivity: number;
  opacity?: number | undefined;
  texture?:
    | {
        /** Image name or data URL (bounded by the document size cap). */
        image: string;
        /** Texture repeat scale (1 = one tile per 100 mm). */
        scale: number;
        rotation: number;
        bumpScale?: number | undefined;
      }
    | undefined;
  custom?: boolean | undefined;
}

/** Decal image placed on a face (parity §10). */
export interface CadDecal {
  id: string;
  name: string;
  image: string;
  /** Mesh triangle/face index the decal is anchored to, if picked. */
  faceIndex?: number | undefined;
  position: [number, number, number];
  normal: [number, number, number];
  /** Width in mm; height follows the image aspect in the viewport. */
  scale: number;
  rotation: number;
  opacity: number;
  /** Continue across adjacent faces (viewport renders one plane). */
  chainFaces?: boolean | undefined;
}

/** Reference-image canvas on a datum plane (parity §10). */
export interface CadCanvas {
  id: string;
  name: string;
  image: string;
  plane: 'XY' | 'XZ' | 'YZ';
  origin: [number, number, number];
  /** Calibrated width in mm. */
  width: number;
  opacity: number;
  visible?: boolean | undefined;
  calibration?: {
    /** Two points in image fractions (0–1 across the width). */
    from: number;
    to: number;
    distanceMm: number;
  };
  expression?: string | undefined;
  comment?: string | undefined;
}

/**
 * Assembly model (parity §8): component definitions carry their own
 * feature program; instances place a definition in a hierarchy tree
 * (parentId, unlimited depth) with a rigid transform. A definition may
 * instead reference another saved design (`externalDesignId`, resolved
 * server-side at recompute so source edits propagate); with
 * `deriveFeatureIds` only those source features are derived.
 */
export interface CadTransform {
  translation: [number, number, number];
  /** Euler angles in degrees, applied Z then Y then X (R = Rz·Ry·Rx). */
  rotation: [number, number, number];
}

export interface CadComponentDefinition {
  id: string;
  name: string;
  /** Independent component origin (parity §4): applied inside the
   * instance transform, so origin planes/axes need not match root. */
  origin?: CadTransform | undefined;
  features?: CadFeature[] | undefined;
  externalDesignId?: number | undefined;
  deriveFeatureIds?: string[] | undefined;
}

export interface CadComponentInstance {
  id: string;
  name: string;
  definitionId: string;
  parentId?: string | undefined;
  transform: CadTransform;
  grounded?: boolean | undefined;
  suppressed?: boolean | undefined;
  /** Reference/phantom: shown, excluded from BOM and assembly mass. */
  phantom?: boolean | undefined;
  /** Variant chosen at insert-configured time (parity §9). */
  configurationId?: string | undefined;
}

export type CadJointType =
  'rigid' | 'revolute' | 'slider' | 'cylindrical' | 'pin-slot' | 'planar' | 'ball';

export interface CadJointLimit {
  min?: number | undefined;
  max?: number | undefined;
  rest?: number;
}

/**
 * Joint between two instances. The child world transform becomes
 * parentWorld ∘ motion(values) ∘ offset, where `offset` is the
 * as-built capture of the child's placement. Channels: revolute
 * [angle°], slider [distance], cylindrical [angle°, distance],
 * pin-slot [angle°, slot distance], planar [u, v, angle°],
 * ball [rx°, ry°, rz°], rigid [].
 */
export interface CadJoint {
  id: string;
  name: string;
  type: CadJointType;
  parentInstanceId: string;
  childInstanceId: string;
  origin: [number, number, number];
  axis: [number, number, number];
  slotDirection?: [number, number, number];
  offset: CadTransform;
  values: [number, number, number];
  limits?: CadJointLimit[];
  stiffness?: number;
  damping?: number | undefined;
  suppressed?: boolean;
}

/** Ratio coupling: driven channel 0 = driver channel 0 × ratio + offset. */
export interface CadMotionLink {
  id: string;
  driverJointId: string;
  drivenJointId: string;
  ratio: number;
  offset?: number;
}

/**
 * Body record (parity §4): one solid/sheet body inside a component.
 * A component holds many bodies; metadata order per component maps
 * to kernel solids in compound order at recompute. Engine in
 * `cad/bodies`.
 */
export interface CadBody {
  id: string;
  name: string;
  /** Owning component instance id; absent = root component. */
  componentId?: string | undefined;
  /** Per-body physical material (§10); falls back to component/body. */
  materialId?: string | undefined;
  appearanceId?: string | undefined;
  visible?: boolean | undefined;
  /** Features that produce this body (conversion moves them). */
  featureIds?: string[] | undefined;
}

/** Rigid group (parity §4): instances that move as one unit. */
export interface CadRigidGroup {
  id: string;
  name: string;
  instanceIds: string[];
}

/** Accessibility preferences (parity §18); engine in `cad/accessibility`. */
export interface CadAccessibilityPrefs {
  announce: boolean;
  highContrastViewport: boolean;
  colourMap: 'viridis' | 'cividis' | 'monochrome';
  motion: 'system' | 'reduced' | 'full';
  largeTargets: boolean;
  /** Sidebar text scale, clamped 1..1.5 by the engine. */
  textScale: number;
}

export interface CadAccessibilityState {
  prefs: CadAccessibilityPrefs;
  designAltText: string;
  /** Component instance id -> alt text. */
  componentAltText: Record<string, string>;
  /** Render gallery entry id -> alt text. */
  renderAltText: Record<string, string>;
}

/** Document metadata (parity §1): properties, project placement,
 * document settings, autosave. Engine in `cad/documents`. */
export type CadDisplayUnit = 'mm' | 'cm' | 'm' | 'in' | 'ft';

export interface CadCustomProperty {
  name: string;
  kind: 'text' | 'number' | 'date' | 'yes-no';
  value: string;
}

export interface CadDocumentSettings {
  displayUnit: CadDisplayUnit;
  fractionalInches: boolean;
  /** Decimal places for displayed lengths, 0..6. */
  precision: number;
  orientation: 'z-up' | 'y-up';
  standard: 'iso' | 'asme';
}

export interface CadDocumentMeta {
  partNumber: string;
  description: string;
  project: string;
  folder: string;
  projectArchived: boolean;
  pinned: boolean;
  trashedAt?: string | undefined;
  hiddenFromRecent: boolean;
  readOnly: boolean;
  /** Direct modelling: timeline capture off (parity §1/§9). */
  directModelling: boolean;
  templateId?: string | undefined;
  lastOpenedAt?: string | undefined;
  settings: CadDocumentSettings;
  customProperties: CadCustomProperty[];
  autosave: { enabled: boolean; intervalMinutes: number };
}

/** Version snapshot metadata (parity §1); snapshot rows only.
 * Engine in `cad/versioning`. */
export interface CadVersionInfo {
  designId: number;
  version: number;
  branch: string;
  authorId: string;
  authorName: string;
  comment: string;
  milestone: boolean;
  source: 'save' | 'manual' | 'restore' | 'branch' | 'merge';
  createdAt: string;
  contentHash: string;
}

/** Versioning state on a live design (parity §1): branch identity,
 * fork point, and pinned external-reference versions by definition id. */
export interface CadVersioning {
  branchName: string;
  branchedFrom?: { designId: number; version: number; branch: string } | undefined;
  referencePins: Record<string, { designId: number; version: number }>;
}

export interface CadDesign {
  version: 1;
  units: 'mm';
  /** Document metadata (parity §1). */
  documentMeta?: CadDocumentMeta | undefined;
  /** Version snapshot metadata (parity §1); snapshot rows only. */
  versionInfo?: CadVersionInfo | undefined;
  /** Branch + reference-pin state (parity §1). */
  versioning?: CadVersioning | undefined;
  /** Timeline marker: only the first N features recompute (parity §9). */
  timelineMarker?: number | undefined;
  /** Design-history capture; false = direct modelling (parity §9). */
  historyCapture?: boolean | undefined;
  capturedPositions?: CadCapturedPosition[] | undefined;
  baseFeature?: CadBaseFeature | undefined;
  featureGroups?: CadFeatureGroup[] | undefined;
  configurations?: CadConfiguration[] | undefined;
  activeConfigurationId?: string | undefined;
  /** Renamed model parameters: `${featureId}.${field}` → display name. */
  modelParameterNames?: Record<string, string> | undefined;
  /** Materials & appearance (parity §10). Custom entries are copies
   * of library items edited in place, persisted with the design. */
  customMaterials?: CadPhysicalMaterial[] | undefined;
  customAppearances?: CadAppearance[] | undefined;
  bodyMaterialId?: string | undefined;
  /** Per-component-instance material overrides (instanceId → id). */
  componentMaterialIds?: Record<string, string> | undefined;
  bodyAppearanceId?: string | undefined;
  /** Per-face appearance overrides (face index → appearance id). */
  faceAppearanceIds?: Record<string, string> | undefined;
  /** Appearance follows the physical material's synced appearance. */
  appearanceFollowsMaterial?: boolean | undefined;
  decals?: CadDecal[] | undefined;
  canvases?: CadCanvas[] | undefined;
  /** Simulation studies (parity §11), multiple per design. */
  simulationStudies?: CadSimulationStudy[] | undefined;
  /** Generative design studies (parity §12), multiple per design. */
  generativeStudies?: CadGenerativeStudy[] | undefined;
  /** CAM setups (parity §13), multiple per design. */
  camSetups?: CadCamSetup[] | undefined;
  /** Custom CAM tools (parity §13), persisted with the design. */
  camTools?: CadCamTool[] | undefined;
  /** Saved CAM operation templates (parity §13). */
  camOperationTemplates?: CadCamOperationTemplate[] | undefined;
  /** Drawings (parity §14), multiple per design. */
  /** Render scenes (parity §15), separate from the design view. */
  renderScenes?: CadRenderScene[] | undefined;
  /** Render gallery entries (parity §15). */
  renderGallery?: CadRenderGalleryEntry[] | undefined;
  /** Animation storyboards (parity §15). */
  /** Linked PCB designs (parity §16), multiple per design. */
  electronicsLinks?: CadElectronicsLink[] | undefined;
  /** Customisation: toolbar/shortcut/marking/preferences (parity §17). */
  customisation?: CadCustomisation | undefined;
  /** Accessibility prefs + alt text (parity §18). */
  accessibility?: CadAccessibilityState | undefined;
  /** Viewport/navigation/selection state (parity §2). */
  viewport?: CadViewportState | undefined;
  storyboards?: CadStoryboard[] | undefined;
  drawings?: CadDrawing[] | undefined;
  parameters?: CadParameter[] | undefined;
  /** Sheet-metal rule defaults for flange/bend features (parity §7). */
  sheetMetalRule?: CadSheetMetalRule | undefined;
  features: CadFeature[];
  componentDefinitions?: CadComponentDefinition[] | undefined;
  components?: CadComponentInstance[] | undefined;
  /** Body records, many per component (parity §4). */
  bodies?: CadBody[] | undefined;
  rigidGroups?: CadRigidGroup[] | undefined;
  /** Active component instance id; absent/'root' = root (§4). New
   * features land in the active component timeline. */
  activeComponentId?: string | undefined;
  joints?: CadJoint[] | undefined;
  motionLinks?: CadMotionLink[] | undefined;
}

/** Simulation (parity §11): voxel hex-8 FEA studies on the body. */
export type CadSimulationStudyType =
  | 'static'
  | 'nonlinear'
  | 'modal'
  | 'thermal'
  | 'thermal-transient'
  | 'thermal-stress'
  | 'buckling'
  | 'fatigue'
  | 'shape-optimisation';

export interface CadSimulationSelector {
  kind: 'face' | 'sphere' | 'all';
  /** Face axis 0=x 1=y 2=z (kind=face). */
  axis?: number;
  side?: 'min' | 'max';
  centre?: [number, number, number];
  radius?: number;
}

export interface CadSimulationLoad {
  id: string;
  kind:
    | 'force'
    | 'pressure'
    | 'moment'
    | 'gravity'
    | 'remote-force'
    | 'bearing'
    | 'temperature'
    | 'heat-flux'
    | 'heat-source';
  selector: CadSimulationSelector;
  /** Force N / moment N·mm / gravity m/s² vector. */
  vector?: [number, number, number];
  /** Pressure MPa / temperature °C / heat W. */
  magnitude?: number | undefined;
}

export interface CadSimulationConstraint {
  id: string;
  kind: 'fixed' | 'pinned' | 'frictionless' | 'prescribed';
  selector: CadSimulationSelector;
  displacement?: [number, number, number];
}

export interface CadSimulationStudy {
  id: string;
  name: string;
  type: CadSimulationStudyType;
  /** Defaults to the body material (§10). */
  materialId?: string | undefined;
  /** Elements along the longest bbox axis (2–14). */
  divisions?: number | undefined;
  loads?: CadSimulationLoad[] | undefined;
  constraints?: CadSimulationConstraint[] | undefined;
  contacts?: Array<{
    id: string;
    kind: 'bonded' | 'separation' | 'sliding' | 'shrink-fit';
    a: CadSimulationSelector;
    b: CadSimulationSelector;
  }>;
  connectors?: Array<{
    id: string;
    kind: 'bolt' | 'pin' | 'spring' | 'rigid-link';
    a: CadSimulationSelector;
    b: CadSimulationSelector;
    stiffness?: number | undefined;
  }>;
  /** Simplification: feature ids suppressed for this study's recompute. */
  suppressFeatureIds?: string[] | undefined;
  ambientC?: number | undefined;
  timeSteps?: number | undefined;
  durationS?: number | undefined;
  cycles?: number | undefined;
  massTargetFraction?: number | undefined;
  preserveSelectors?: CadSimulationSelector[] | undefined;
  deformedScale?: number | undefined;
}

export interface CadSimulationResult {
  studyId: string;
  type: CadSimulationStudyType;
  materialId: string;
  mesh: {
    elements: number;
    nodes: number;
    elementSizeMm: [number, number, number];
    maxAspectRatio: number;
    jacobianWarnings: number;
    volumeMm3: number;
  };
  warnings: string[];
  nodePositions: number[];
  elementCentres: number[];
  displacements?: number[];
  displacementMagnitude?: number[];
  maxDisplacementMm?: number;
  vonMisesMpa?: number[];
  maxVonMisesMpa?: number;
  principalMpa?: Array<[number, number, number]>;
  maxPrincipalMpa?: number;
  maxStrain?: number;
  safetyFactor?: number[];
  minSafetyFactor?: number;
  reactionsN?: [number, number, number];
  solver?: { iterations: number; residual: number };
  deformedPositions?: number[];
  temperatures?: number[];
  maxTemperatureC?: number;
  minTemperatureC?: number;
  heatFluxWPerMm2?: number;
  temperatureHistory?: Array<{ timeS: number; maxC: number; meanC: number }>;
  modalFrequenciesHz?: number[];
  modeShape?: number[] | undefined;
  bucklingLoadFactor?: number | null;
  fatigue?: {
    stressAmplitudeMpa: number;
    lifeCycles: number | null;
    damageAtCycles: number;
    enduranceLimitMpa: number;
  };
  optimisation?: {
    densities: number[];
    massFraction: number;
    massSavingPercent: number;
    targetFraction: number;
  };
}

export interface CadMassProperties {
  volume: number;
  area: number;
  centroid: [number, number, number];
  /** Principal moments of inertia about the centroid (mm⁵, unit density). */
  inertia: [number, number, number];
  bbox: { min: [number, number, number]; max: [number, number, number] };
}

export interface CadAssemblyInstanceResult {
  instanceId: string;
  name: string;
  definitionId: string;
  phantom: boolean;
  matrix: number[];
  mass: CadMassProperties;
  /** Per-body kernel split of this instance (parity §4). */
  bodies?: CadKernelBody[] | undefined;
}

/** One kernel solid/sheet of a recomputed compound (parity §4). */
export interface CadKernelBody {
  index: number;
  kind: 'solid' | 'sheet';
  mass: CadMassProperties;
}

/** Kernel body enriched with document metadata + material (§4). */
export interface CadBodyResult extends CadKernelBody {
  bodyId: string;
  name: string;
  componentId?: string | undefined;
  materialId?: string | undefined;
  materialName?: string | undefined;
  visible: boolean;
  /** Mass in grams from volume × material density; null unassigned. */
  massGrams: number | null;
}

export interface CadRecomputeResult {
  mesh: { positions: number[]; indices: number[] };
  mass: CadMassProperties;
  /** Per-body properties, enriched server-side (parity §4). */
  bodies?: CadBodyResult[] | undefined;
  featureStates: Array<{ featureId: string; status: string; message?: string }>;
  /** Non-fatal recompute warnings (redundant constraints, stale
   * configuration references, rolled-back marker) — parity §9. */
  warnings?: string[] | undefined;
  referenceGeometry: CadReferenceGeometry[];
  assembly?: {
    instances: CadAssemblyInstanceResult[];
    interference: Array<{ a: string; b: string; volume: number }>;
    clearances: Array<{ a: string; b: string; distance: number }>;
  };
}

export function defaultCadDesign(): CadDesign {
  return {
    version: 1,
    units: 'mm',
    features: [
      {
        id: 'sketch-1',
        kind: 'sketch',
        name: 'Sketch1',
        plane: 'XY',
        entities: [
          { type: 'line', x1: -25, y1: -15, x2: 25, y2: -15 },
          { type: 'line', x1: 25, y1: -15, x2: 25, y2: 15 },
          { type: 'line', x1: 25, y1: 15, x2: -25, y2: 15 },
          { type: 'line', x1: -25, y1: 15, x2: -25, y2: -15 },
        ],
        constraints: [
          {
            id: 'c1',
            kind: 'coincident',
            a: { entity: 0, point: 'end' },
            b: { entity: 1, point: 'start' },
          },
          {
            id: 'c2',
            kind: 'coincident',
            a: { entity: 1, point: 'end' },
            b: { entity: 2, point: 'start' },
          },
          {
            id: 'c3',
            kind: 'coincident',
            a: { entity: 2, point: 'end' },
            b: { entity: 3, point: 'start' },
          },
          {
            id: 'c4',
            kind: 'coincident',
            a: { entity: 3, point: 'end' },
            b: { entity: 0, point: 'start' },
          },
          { id: 'c5', kind: 'horizontal', entity: 0 },
          { id: 'c6', kind: 'horizontal', entity: 2 },
          { id: 'c7', kind: 'vertical', entity: 1 },
          { id: 'c8', kind: 'vertical', entity: 3 },
          { id: 'c9', kind: 'length', entity: 0, value: 50 },
          { id: 'c10', kind: 'length', entity: 1, value: 30 },
          { id: 'c11', kind: 'fix', point: { entity: 0, point: 'start' }, x: -25, y: -15 },
        ],
      },
      {
        id: 'extrude-1',
        kind: 'extrude',
        name: 'Extrude1',
        sketchId: 'sketch-1',
        depth: 10,
        operation: 'new',
      },
    ],
  };
}

/** Generative design (parity §12): SIMP topology optimisation over the
 * §11 FEA stack, one outcome per material × manufacturing method. */
export type CadGenerativeMethod =
  'additive' | 'milling-3axis' | 'milling-5axis' | 'casting' | 'die-casting' | 'unrestricted';

export interface CadGenerativeLoadCase {
  id: string;
  name: string;
  loads: CadSimulationLoad[];
  constraints: CadSimulationConstraint[];
}

export interface CadGenerativeManufacturing {
  id: string;
  method: CadGenerativeMethod;
  /** Additive build direction / casting draw direction (unit-ish). */
  direction?: [number, number, number];
  /** Additive: max self-supporting overhang from horizontal, degrees. */
  overhangAngleDeg?: number;
  /** Milling: tool access directions. */
  toolAccessDirections?: Array<[number, number, number]>;
  /** Milling: smallest tool radius, mm (min feature radius). */
  minToolRadiusMm?: number;
}

export interface CadGenerativeStudy {
  id: string;
  name: string;
  divisions?: number;
  /** Geometry kept solid in every outcome. */
  preserveSelectors?: CadSimulationSelector[];
  /** Geometry kept void in every outcome. */
  obstacleSelectors?: CadSimulationSelector[];
  loadCases: CadGenerativeLoadCase[];
  manufacturing: CadGenerativeManufacturing[];
  materialCandidates: Array<{ materialId: string; costPerKg?: number }>;
  objective: 'minimise-mass' | 'maximise-stiffness';
  safetyFactorTarget?: number;
  massTargetFraction?: number;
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
  cornerRadiusMm?: number;
  flutes: number;
  fluteLengthMm: number;
  overallLengthMm: number;
  material: 'carbide' | 'hss' | 'ceramic';
  holderDiameterMm: number;
  holderLengthMm: number;
  stickOutMm: number;
  toolNumber: number;
  /** Tap / thread-mill pitch, mm. */
  threadPitchMm?: number;
  /** Chamfer / V-bit included angle, degrees. */
  angleDeg?: number;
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
  params: Partial<Omit<CadCamOperation, 'id' | 'name' | 'kind' | 'geometry'>>;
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
