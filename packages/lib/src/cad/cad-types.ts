/**
 * CAD design document contract (.agents/plans/fusion360-editor.md).
 * Import-free and server-safe: the document is a feature program —
 * sketches + extrudes — recomputed by the OCCT kernel server-side.
 * Units are millimetres.
 */

export type * from '@dockflow/lib/cad/customisation-types';
export type * from '@dockflow/lib/cad/drawing-types';
export type * from '@dockflow/lib/cad/electronics-types';
export type * from '@dockflow/lib/cad/render-types';
export type * from '@dockflow/lib/cad/viewport-types';

/**
 * Entity role (parity §3): construction/centreline/reference
 * entities never form profile faces; centreline entities are the
 * revolve/pattern axis candidates. Absent = normal profile geometry.
 */

export type {
  CadAlignFace,
  CadAlignFeature,
  CadAxis,
  CadChamferFeature,
  CadChamferMode,
  CadCombineFeature,
  CadCombineOperation,
  CadConstraint,
  CadDraftFeature,
  CadEdgeSelector,
  CadExtendEdge,
  CadExtendType,
  CadFaceSet,
  CadFilletFeature,
  CadFilletMode,
  CadFilletStation,
  CadHoleFeature,
  CadLoftEndCondition,
  CadLoftFeature,
  CadLoftGuideRail,
  CadMirrorFace,
  CadMirrorFeature,
  CadMoveFeature,
  CadPatchEdgeCondition,
  CadPatternComputeType,
  CadPatternFeature,
  CadPatternTargetType,
  CadPointRef,
  CadPrimitiveFeature,
  CadRuledDirectionType,
  CadSketchEntity,
  CadSketchEntityRole,
  CadSketchFeature,
  CadSketchHost,
  CadSketchPoint,
  CadSketchReference3d,
  CadSketchText,
  CadSolveResult,
  CadSurfaceExtensionType,
  CadSurfaceKeep,
  CadSweepFeature,
  CadSweepOrientation,
  CadTangentCylinder,
  CadThreadSpec,
  CadToolShape,
  CadTrimKeepSide,
  CadTrimTool,
} from '@dockflow/lib/cad/cad-types/part-01';
/** Split into declaration parts under ./cad-types/ so no single file is a god-file. */
export { constraintEntityIndexes } from '@dockflow/lib/cad/cad-types/part-01';
export type {
  CadBaseFeature,
  CadCapturedPosition,
  CadConfiguration,
  CadEmbossCylinder,
  CadEmbossFeature,
  CadEmbossMode,
  CadExtendSurfaceFeature,
  CadFeature,
  CadFormBody,
  CadFormConvertTarget,
  CadFormDisplayMode,
  CadFormFeature,
  CadFormOperation,
  CadFormPrimitive,
  CadFormSelectionMode,
  CadFormSymmetry,
  CadImportFeature,
  CadParameter,
  CadParameterUnit,
  CadPatchFeature,
  CadRuledSurfaceFeature,
  CadSheetEdge,
  CadSheetMetalRule,
  CadSolidFeature,
  CadSweepSurfaceFeature,
  CadTrimSurfaceFeature,
} from '@dockflow/lib/cad/cad-types/part-02';
export type {
  CadAccessibilityState,
  CadAppearance,
  CadBody,
  CadBodyResult,
  CadCanvas,
  CadComponentInstance,
  CadCustomProperty,
  CadDesign,
  CadDisplayUnit,
  CadDocumentMeta,
  CadGenerativeMethod,
  CadJoint,
  CadJointType,
  CadKernelBody,
  CadMassProperties,
  CadPhysicalMaterial,
  CadRecomputeResult,
  CadRigidGroup,
  CadSimulationResult,
  CadSimulationSelector,
  CadSimulationStudy,
  CadSimulationStudyType,
  CadTransform,
  CadVersionInfo,
  CadVersioning,
} from '@dockflow/lib/cad/cad-types/part-03';
export { defaultCadDesign } from '@dockflow/lib/cad/cad-types/part-03';
export type {
  CadCamBounds,
  CadCamGeometry,
  CadCamMachine,
  CadCamMove,
  CadCamOperation,
  CadCamOperationKind,
  CadCamOperationResult,
  CadCamOperationTemplate,
  CadCamPostId,
  CadCamResult,
  CadCamSetup,
  CadCamSimulation,
  CadCamSurface,
  CadCamTool,
  CadGenerativeManufacturing,
  CadGenerativeOutcome,
  CadGenerativeStudy,
} from '@dockflow/lib/cad/cad-types/part-04';
