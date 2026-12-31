import type {
  CadAlignFeature,
  CadAxis,
  CadBooleanOperation,
  CadChamferFeature,
  CadCoilFeature,
  CadCombineFeature,
  CadConstructionAxisFeature,
  CadConstructionPlaneFeature,
  CadConstructionPointFeature,
  CadDraftFeature,
  CadExtendEdge,
  CadExtrudeFeature,
  CadFilletFeature,
  CadHoleFeature,
  CadLoftFeature,
  CadMirrorFace,
  CadMirrorFeature,
  CadMoveFeature,
  CadPatchEdgeCondition,
  CadPatchNamedEdgeCondition,
  CadPatternFeature,
  CadPipeFeature,
  CadPrimitiveFeature,
  CadRevolveFeature,
  CadRuledDirectionType,
  CadScaleFeature,
  CadShellFeature,
  CadSketchFeature,
  CadSolidFeatureBase,
  CadSplitFeature,
  CadSurfaceExtensionType,
  CadSurfaceExtrudeFeature,
  CadSurfaceKeep,
  CadSurfaceLoftFeature,
  CadSurfaceRevolveFeature,
  CadSurfaceSweepFeature,
  CadSweepFeature,
  CadThreadFeature,
  CadTrimKeepSide,
  CadTrimTool,
} from '@dockflow/lib/cad/cad-types/part-01';
import type { CadTransform } from '@dockflow/lib/cad/cad-types/part-03';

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
  sketchId: string;
  z: number;
  edgeCondition?: CadPatchNamedEdgeCondition | undefined;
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
}

/**
 * Ruled surface (§5): between two section sketches (`sections`) or
 * between two edge polylines (`edgeA`/`edgeB`, slice 32).
 */
export interface CadRuledSurfaceFeature extends CadSolidFeatureBase {
  kind: 'ruledSurface';
  /** Exactly one source: two sketch `sections`, or `edgeA`+`edgeB`
   * polylines (kernel warns and skips when neither is usable). */
  sections?: Array<{ sketchId: string; z: number; scale?: number | undefined }> | undefined;
  edgeA?: Array<[number, number, number]> | undefined;
  edgeB?: Array<[number, number, number]> | undefined;
  directionType?: CadRuledDirectionType | undefined;
  /** Sweep direction / tangent correspondence shift (0..1). */
  direction?: [number, number, number] | undefined;
  distance?: number | undefined;
  tangentShift?: number | undefined;
  operation: CadBooleanOperation;
}

/**
 * Trim the sheet body (§5): by an origin plane (`plane`/`offset`,
 * keeping one/both sides) or by curve/sketch/face/plane tool
 * (`tool`, slice 32).
 */
export interface CadTrimSurfaceFeature extends CadSolidFeatureBase {
  kind: 'trimSurface';
  /** Exactly one mode: `plane`+`offset`, or a `tool` (kernel warns
   * and skips when neither is usable). */
  plane?: 'XY' | 'XZ' | 'YZ' | undefined;
  offset?: number | undefined;
  keep?: CadSurfaceKeep | undefined;
  tool?: CadTrimTool | undefined;
  keepSide?: CadTrimKeepSide | undefined;
  /** Closed loop for the curve tool. */
  curve?: Array<[number, number, number]> | undefined;
  sketchId?: string | undefined;
  z?: number | undefined;
  face?: CadMirrorFace | undefined;
  planePoint?: [number, number, number] | undefined;
  planeNormal?: [number, number, number] | undefined;
}

/** Untrim: restore the boundary before the named trim (parity §5). */
export interface CadUntrimSurfaceFeature extends CadSolidFeatureBase {
  kind: 'untrimSurface';
  targetFeatureId: string;
}

/**
 * Extend the sheet boundary by `distance` (§5), optionally from a
 * named boundary edge / edge polyline (slice 32).
 */
export interface CadExtendSurfaceFeature extends CadSolidFeatureBase {
  kind: 'extendSurface';
  distance?: number | undefined;
  extensionType?: CadSurfaceExtensionType | undefined;
  edge?: CadExtendEdge | undefined;
  edgePoints?: Array<[number, number, number]> | undefined;
  /** Extend until the edge reaches this point's projection. */
  toPoint?: [number, number, number] | undefined;
  direction?: [number, number, number] | undefined;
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
      /** Exactly one mode: `plane`+`offset`, or a `tool` (kernel warns
       * and skips when neither is usable). */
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
  primitive: CadFormPrimitive;
  size: [number, number, number];
  origin?: [number, number, number] | undefined;
  segments?: [number, number] | undefined;
  sourceFace?: 'top' | 'bottom' | undefined;
  displayMode?: CadFormDisplayMode | undefined;
  selectionMode?: CadFormSelectionMode | undefined;
  operations?: CadFormOperation[] | undefined;
  /** Sculpted control net; editing it reopens the feature (§6). */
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
  side?: 'inside' | 'outside' | 'both' | undefined;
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
  ribType?: 'rib' | 'web' | undefined;
  thickness: number;
  depth: number;
  operation: CadBooleanOperation;
}

export type CadEmbossMode = 'emboss' | 'deboss';

/** Cylindrical face an emboss/deboss profile is projected onto. */
export interface CadEmbossCylinder {
  /** Cylinder axis XY position (axis is Z). */
  centre: [number, number];
  radius: number;
  /** Angle of the profile centre around the axis, degrees. */
  angleDeg?: number | undefined;
}

/**
 * Emboss (raised) / deboss (engraved) a sketch profile onto a
 * cylindrical face (parity §4). The profile is in tangent-plane
 * coordinates (x circumferential, y axial), projected radially;
 * `depth` is the radial height/depth from the face and positive
 * `taperAngle` narrows the profile away from the face. Absent
 * `cylinder` falls back to the sketch's tangent-cylinder host.
 */
export interface CadEmbossFeature extends CadSolidFeatureBase {
  kind: 'emboss';
  sketchId: string;
  mode?: CadEmbossMode | undefined;
  depth: number;
  taperAngle?: number | undefined;
  cylinder?: CadEmbossCylinder | undefined;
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
  thickness?: number | undefined;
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
  angle?: number | undefined;
  bendRadius?: number | undefined;
  thickness?: number | undefined;
  bendPosition?: CadBendPosition | undefined;
  reliefWidth?: number | undefined;
  cornerTreatment?: 'miter' | 'overlap' | undefined;
}

/** Hem: fold an edge back over the base (closed/open/teardrop/rolled). */
export interface CadHemFeature extends CadSolidFeatureBase {
  kind: 'hem';
  edge: CadSheetEdge;
  hemType: 'closed' | 'open' | 'teardrop' | 'rolled';
  /** Returned leg length beyond the bend (mm). */
  length: number;
  bendRadius?: number | undefined;
  thickness?: number | undefined;
  reliefWidth?: number | undefined;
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
  thickness?: number | undefined;
  reliefWidth?: number | undefined;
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
  angle?: number | undefined;
  bendRadius?: number | undefined;
  thickness?: number | undefined;
  reliefWidth?: number | undefined;
}

/** Sheet-aware punch through the base (circle / slot / rectangle). */
export interface CadPunchFeature extends CadSolidFeatureBase {
  kind: 'punch';
  shape: 'circle' | 'slot' | 'rectangle';
  position: [number, number];
  /** Circle diameter, or slot/rectangle width (x) — see `size`. */
  diameter: number;
  /** Slot/rectangle length (y); defaults to `diameter`. */
  size?: number | undefined;
  cornerRadius?: number | undefined;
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
  dataBase64?: string | undefined;
  mesh?: { positionsBase64: string; indicesBase64: string; triangles: number } | undefined;
  bodies?:
    | Array<{
        name: string;
        color?: string | undefined;
        material?: string | undefined;
        triangleStart: number;
        triangleCount: number;
      }>
    | undefined;
  operation: CadBooleanOperation;
  /** Source-unit → mm scale applied at import. */
  unitScale: number;
  healed?: boolean | undefined;
  stitchToleranceMm?: number | undefined;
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
  | CadEmbossFeature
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
