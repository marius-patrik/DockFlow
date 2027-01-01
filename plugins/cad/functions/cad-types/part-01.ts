export type CadSketchEntityRole = 'normal' | 'construction' | 'centreline' | 'reference';

export type CadSketchEntity =
  | {
      type: 'line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      role?: CadSketchEntityRole | undefined;
    }
  | {
      type: 'arc';
      x1: number;
      y1: number;
      xm: number;
      ym: number;
      x2: number;
      y2: number;
      role?: CadSketchEntityRole | undefined;
    }
  | { type: 'circle'; cx: number; cy: number; r: number; role?: CadSketchEntityRole | undefined };

/** Reference to a named point of a sketch entity (by entity index). */
export interface CadPointRef {
  entity: number;
  point: 'start' | 'end' | 'mid' | 'center';
}

/**
 * Sketch constraint (.agents/requirements/fusion360-editor.md § Sketch solver).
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
      driven?: boolean | undefined;
    }
  | {
      id: string;
      kind: 'distanceX';
      a: CadPointRef;
      b: CadPointRef;
      value: number;
      driven?: boolean | undefined;
    }
  | {
      id: string;
      kind: 'distanceY';
      a: CadPointRef;
      b: CadPointRef;
      value: number;
      driven?: boolean | undefined;
    }
  | { id: string; kind: 'length'; entity: number; value: number; driven?: boolean | undefined }
  | { id: string; kind: 'radius'; entity: number; value: number; driven?: boolean | undefined }
  | { id: string; kind: 'diameter'; entity: number; value: number; driven?: boolean | undefined }
  | { id: string; kind: 'angle'; a: number; b: number; value: number; driven?: boolean | undefined }
  | {
      id: string;
      kind: 'pointLineDistance';
      point: CadPointRef;
      entity: number;
      value: number;
      driven?: boolean | undefined;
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
  bold?: boolean | undefined;
  italic?: boolean | undefined;
  align: 'left' | 'centre' | 'right';
  /** Entity index whose curve the text follows, when on a path. */
  pathEntityIndex?: number | undefined;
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
  host?: CadSketchHost | undefined;
  /** Normal flip + horizontal/vertical axis choice. */
  orientation?: { flipNormal?: boolean | undefined; swapAxes?: boolean | undefined } | undefined;
  visible?: boolean | undefined;
  /** Owning component instance id; absent = root component. */
  componentId?: string | undefined;
  entities: CadSketchEntity[];
  constraints?: CadConstraint[] | undefined;
  /** Show dimension annotations for this sketch (default shown). */
  showDimensions?: boolean | undefined;
  points?: CadSketchPoint[] | undefined;
  texts?: CadSketchText[] | undefined;
  reference3d?: CadSketchReference3d[] | undefined;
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
export interface CadSolidFeatureBase {
  id: string;
  name: string;
  suppressed?: boolean | undefined;
  expressions?: Record<string, string> | undefined;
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
  extent?: 'distance' | 'symmetric' | 'two-sided' | 'through-all' | 'to-object' | undefined;
  /** Second-side depth for two-sided extents. */
  depth2?: number | undefined;
  /** Target plane height for to-object extents (world Z of the face). */
  targetZ?: number | undefined;
  /** Thin-wall extrude: wall thickness instead of a filled profile. */
  thinWall?: number | undefined;
  thinSide?: 'inside' | 'outside' | 'both' | undefined;
  /** Draft/taper angle: degrees; positive tapers vertical faces inward going up. */
  taperAngle?: number | undefined;
  operation: CadBooleanOperation;
}

export interface CadRevolveFeature extends CadSolidFeatureBase {
  kind: 'revolve';
  sketchId: string;
  /** Sketch-plane axis through the origin the profile revolves about. */
  axis: 'x' | 'y';
  angle: number;
  /** Revolve symmetric about the sketch plane instead of one-sided. */
  symmetric?: boolean | undefined;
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
  mode?: CadFilletMode | undefined;
  /** End radius for variable mode (linear law radius → radiusEnd). */
  radiusEnd?: number | undefined;
  /** Variable-radius stations; overrides the linear law when present. */
  stations?: CadFilletStation[] | undefined;
  /** Chord mode: chord between tangent points; radius is resolved. */
  chordLength?: number | undefined;
  /** Chord mode dihedral angle in degrees (default 90). */
  dihedralDeg?: number | undefined;
  /** Face / full-round mode: which face set's rim edges are filleted. */
  faceSet?: CadFaceSet | undefined;
  /** Corner setback: end fraction (0..0.45) tapering to setbackRadius. */
  cornerSetback?: number | undefined;
  setbackRadius?: number | undefined;
  /** Expand selection along tangent-continuous edges. */
  tangentChain?: boolean | undefined;
  continuity?: 'tangent' | 'curvature' | undefined;
}

export interface CadChamferFeature extends CadSolidFeatureBase {
  kind: 'chamfer';
  distance: number;
  /** Second distance for asymmetric (distance-distance) chamfers. */
  distance2?: number | undefined;
  edges: CadEdgeSelector;
  /** Dress-up depth (slice 29); absent = equal / legacy two-distance. */
  mode?: CadChamferMode | undefined;
  /** Distance-angle mode angle in degrees; d2 = d·tan(angle). */
  angleDeg?: number | undefined;
  /** Swap the two distances (which face gets the larger setback). */
  flip?: boolean | undefined;
  tangentChain?: boolean | undefined;
}

export interface CadShellFeature extends CadSolidFeatureBase {
  kind: 'shell';
  thickness: number;
  direction?: 'inside' | 'outside' | undefined;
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
  throughAll?: boolean | undefined;
  holeType: 'simple' | 'counterbore' | 'countersink' | 'spotface';
  counterboreDiameter?: number | undefined;
  counterboreDepth?: number | undefined;
  countersinkDiameter?: number | undefined;
  countersinkAngle?: number | undefined;
  drillPointAngle?: number | undefined;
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
  counts?: [number, number, number] | undefined;
  spacing?: [number, number, number] | undefined;
  /** Circular/path: instance count, total angle (degrees), axis through origin. */
  count?: number | undefined;
  totalAngle?: number | undefined;
  axis?: CadAxis | undefined;
  /** Linear instance indexes (0 = original) to omit. */
  suppressedInstances?: number[] | undefined;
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
  rotationAxis?: CadAxis | undefined;
  rotationAngle?: number | undefined;
  /** Keep the original body and fuse the moved copy. */
  copy?: boolean | undefined;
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

/** Sweep profile orientation along the path (parity §4). */
export type CadSweepOrientation = 'perpendicular' | 'parallel' | 'fixed-twist';

/** Sweep: closed sketch profile swept along a 3D polyline path. The
 * profile face is translated so the sketch origin sits at path[0].
 * With none of orientation/twistAngle/scaleEnd set the kernel uses
 * the plain OCCT pipe; setting any of them switches to the station
 * loft in lib/cad/solid-sweep.ts (mirrored in the kernel). */
export interface CadSweepFeature extends CadSolidFeatureBase {
  kind: 'sweep';
  sketchId: string;
  path: Array<[number, number, number]>;
  /** Default 'perpendicular' when twist/scale are set. */
  orientation?: CadSweepOrientation | undefined;
  /** Total twist about the path tangent, degrees, by arc length. */
  twistAngle?: number | undefined;
  /** Profile scale at the path end (1 at start), linear by arc length. */
  scaleEnd?: number | undefined;
  operation: CadBooleanOperation;
}

export type CadLoftEndCondition = 'free' | 'tangent' | 'smooth';

/** Guide rail for a loft: 3D polyline beside the loft (parity §4). */
export interface CadLoftGuideRail {
  points: Array<[number, number, number]>;
}

/** Loft through sketch-profile sections placed at heights along Z,
 * each optionally scaled about the origin. Guide rails scale the
 * profile by their distance from the centreline relative to the
 * first section; the centreline polyline carries the profile
 * origin; tangent/smooth end conditions pin the surface derivative
 * at the end profiles (engine: lib/cad/solid-loft.ts). */
export interface CadLoftFeature extends CadSolidFeatureBase {
  kind: 'loft';
  sections: Array<{ sketchId: string; z: number; scale?: number | undefined }>;
  /** Ruled (straight) surface between sections instead of smooth. */
  ruled?: boolean | undefined;
  guideRails?: CadLoftGuideRail[] | undefined;
  /** Spine polyline the profile origin rides (interpolated by z). */
  centreline?: Array<[number, number, number]> | undefined;
  startCondition?: CadLoftEndCondition | undefined;
  endCondition?: CadLoftEndCondition | undefined;
  /** End-derivative multiplier for tangent/smooth (default 1). */
  startMagnitude?: number | undefined;
  endMagnitude?: number | undefined;
  operation: CadBooleanOperation;
}

/** Coil (helix sweep) about the Z axis through `origin`. */
export interface CadCoilFeature extends CadSolidFeatureBase {
  kind: 'coil';
  /** Centreline radius at the base; `endRadius` tapers it. */
  radius: number;
  endRadius?: number | undefined;
  height: number;
  revolutions: number;
  sectionDiameter: number;
  sectionShape?: 'circle' | 'square' | undefined;
  handedness?: 'right' | 'left' | undefined;
  origin: [number, number, number];
  operation: CadBooleanOperation;
}

/** Pipe: circular section swept along a 3D polyline path. */
export interface CadPipeFeature extends CadSolidFeatureBase {
  kind: 'pipe';
  path: Array<[number, number, number]>;
  diameter: number;
  /** Wall thickness; 0/omitted = solid. */
  hollowThickness?: number | undefined;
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
/** Cylindrical face a tangent construction plane touches (parity §4). */
export interface CadTangentCylinder {
  /** A point on the cylinder axis. */
  centre: [number, number, number];
  /** Cylinder axis direction (normalised at resolve/recompute). */
  axis: [number, number, number];
  radius: number;
  /** Angle around the axis from the deterministic reference radial. */
  angleDeg: number;
  /** Plane on the opposite side, normal outward there. */
  flip?: boolean | undefined;
}

export interface CadConstructionPlaneFeature extends CadSolidFeatureBase {
  kind: 'constructionPlane';
  mode: 'offset' | 'angle' | 'three-points' | 'midplane' | 'tangent';
  basePlane: 'XY' | 'XZ' | 'YZ';
  /** Offset along the base-plane normal (midplane: first face offset). */
  offset: number;
  /** Midplane: second face offset; the plane sits halfway between. */
  offset2?: number | undefined;
  /** Angle mode: degrees about `rotationAxis` through the offset origin. */
  angle?: number | undefined;
  rotationAxis?: CadAxis | undefined;
  /** Three-points mode: origin, X-direction point, in-plane point. */
  points?:
    | [[number, number, number], [number, number, number], [number, number, number]]
    | undefined;
  /** Tangent mode: the cylindrical face the plane touches. */
  tangentCylinder?: CadTangentCylinder | undefined;
  visible?: boolean | undefined;
}

export interface CadConstructionAxisFeature extends CadSolidFeatureBase {
  kind: 'constructionAxis';
  mode: 'two-points' | 'origin' | 'direction';
  origin: [number, number, number];
  /** Two-points mode: second point. Direction mode: direction vector. */
  end?: [number, number, number] | undefined;
  /** Origin mode: which origin axis. */
  axis?: CadAxis | undefined;
  visible?: boolean | undefined;
}

export interface CadConstructionPointFeature extends CadSolidFeatureBase {
  kind: 'constructionPoint';
  position: [number, number, number];
  visible?: boolean | undefined;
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
  ruled?: boolean | undefined;
  operation: CadBooleanOperation;
}

/** Patch edge continuity: named (free/tangent/curvature) and G-continuity spellings. */
export type CadPatchEdgeCondition = 'free' | 'tangent' | 'curvature' | 'g0' | 'g1' | 'g2';
/** Named continuity for a patch's single edgeCondition (server schema). */
export type CadPatchNamedEdgeCondition = 'free' | 'tangent' | 'curvature';
export type CadRuledDirectionType = 'normal' | 'tangent' | 'sweep';
export type CadSurfaceKeep = 'positive' | 'negative' | 'both';
export type CadSurfaceExtensionType = 'natural' | 'linear';
export type CadTrimTool = 'curve' | 'sketch' | 'face' | 'plane';
export type CadTrimKeepSide = 'inside' | 'outside' | 'both';
export type CadExtendType = CadSurfaceExtensionType;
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
