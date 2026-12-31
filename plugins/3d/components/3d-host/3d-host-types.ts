import type { UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';
import type { BlenderSceneDocument } from '../../functions/scene-types';

/** Signed-in user the 3D panel's account-scoped state needs. */
export interface ThreeDSession {
  user: { id: string; name?: string | null; email?: string | null };
}

/**
 * One server query procedure the panel calls through React Query:
 * the client registers the real tRPC procedure, whose queryOptions /
 * queryKey / queryFilter keep the cache keys identical to the
 * shell's. Output shapes are declared here for the fields the panel
 * reads; the client glue asserts every declared procedure name
 * against the real router, so drift fails typecheck at
 * registration, never at runtime.
 */
export interface ThreeDQueryProcedure<Input, Output> {
  queryOptions: (...args: Input extends void ? [] : [input: Input]) => UseQueryOptions<
    Output,
    Error,
    Output,
    readonly unknown[]
  > & {
    queryKey: readonly unknown[];
  };
  queryKey: (...args: Input extends void ? [] : [input?: Partial<Input>]) => readonly unknown[];
  queryFilter: (...args: Input extends void ? [] : [input?: Partial<Input>]) => {
    queryKey: readonly unknown[];
  };
}

/** One server mutation procedure, same registration contract as queries. */
export interface ThreeDMutationProcedure<Input, Output> {
  mutationOptions: (
    options?: UseMutationOptions<Output, Error, Input>,
  ) => UseMutationOptions<Output, Error, Input>;
}

/**
 * Mutation input: the server procedure's own options object (scene /
 * object payloads, operator options), named per procedure in the
 * router; the client glue asserts each procedure exists.
 */
export type ThreeDInput = Record<string, unknown>;

/** blender.list entry; the panel opens the first scene by id. */
export interface ThreeDSceneListItem {
  id: number;
}

/** blender.get / blender.create answer: the opened scene. */
export interface ThreeDScene {
  id: number;
  document: BlenderSceneDocument;
  updatedAt: string;
}

/** Scene document + version stamp the panel applies after an edit. */
export interface ThreeDSceneDocumentAnswer {
  document: BlenderSceneDocument;
  updatedAt: string;
}

/** blender.save answer; the panel keeps the new version stamp. */
export interface ThreeDSaveAnswer {
  updatedAt: string;
}

/** Operator answer: the edited scene the panel applies. */
export interface ThreeDOperatorAnswer {
  scene: ThreeDSceneDocumentAnswer;
}

/** addObject / convertTextToCurve answer: scene plus the new object. */
export interface ThreeDObjectAnswer {
  scene: ThreeDSceneDocumentAnswer;
  object: { id: string };
}

/** blender.exportGltf answer: the downloadable glTF payload. */
export interface ThreeDExportAnswer {
  dataBase64: string;
  mime: string;
  fileName: string;
}

/** blender.textFonts catalogue entry. */
export interface ThreeDTextFont {
  family: string;
  styles: string[];
}

/**
 * Server blender API the 3D panel syncs through: every procedure the
 * panel calls, named as in the blender router (88 procedures:
 * 4 React Query queries, 84 mutations). The client registers
 * the tRPC-backed implementation; the plugin never imports the
 * client, the auth client or the router type (multipackage
 * dependency direction).
 */
export interface ThreeDApi {
  blender: {
    addConstraint: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    addModifier: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    addObject: ThreeDMutationProcedure<ThreeDInput, ThreeDObjectAnswer>;
    animationOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    applyModifier: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    armatureOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    bake: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    bakeAll: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    brushAssetDelete: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    brushAssetSave: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    convertTextToCurve: ThreeDMutationProcedure<ThreeDInput, ThreeDObjectAnswer>;
    convertToMesh: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    create: ThreeDMutationProcedure<ThreeDInput, ThreeDScene>;
    curveOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    deleteObject: ThreeDMutationProcedure<ThreeDInput, ThreeDSceneDocumentAnswer>;
    duplicateModifier: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    duplicateObject: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    exportGltf: ThreeDQueryProcedure<{ sceneId: number }, ThreeDExportAnswer>;
    geometryNodeOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    get: ThreeDQueryProcedure<{ id: number }, ThreeDScene>;
    greasePencilOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    imageCreate: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    imageOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    imageUpdate: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    imageUpload: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    importGltf: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    inputOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    latticeOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    lightTreeOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    list: ThreeDQueryProcedure<void, ThreeDSceneListItem[]>;
    materialAssignFaces: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    materialCreate: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    materialNodeOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    materialOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    materialSlot: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    materialUpdate: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    meshOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    metaballOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    moveConstraint: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    moveModifier: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    nodeGroupOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    paintOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    paintSlotOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    paintStroke: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    particleOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    performanceOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    physicsOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    pointCloudOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    removeConstraint: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    removeModifier: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    renderOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    save: ThreeDMutationProcedure<ThreeDInput, ThreeDSaveAnswer>;
    scriptingOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    sculptFaceSetOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    sculptFilter: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    sculptHide: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    sculptMaskBy: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    sculptMaskOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    sculptMultires: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    sculptRemesh: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    sculptStroke: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    sculptTrim: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    sequencerOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    surfaceOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    textFonts: ThreeDQueryProcedure<void, ThreeDTextFont[]>;
    texturePaintStroke: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    trackingOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    updateCamera: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    updateConstraint: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    updateCurve: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    updateEmpty: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    updateLattice: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    updateLight: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    updateMetaball: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    updateModifier: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    updatePointCloud: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    updateSpeaker: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    updateSurface: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    updateText: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    updateVolume: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    uvMap: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    uvOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    uvSeams: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    uvUnwrap: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    vertexGroup: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    volumeOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    workspacesOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
    worldOperator: ThreeDMutationProcedure<ThreeDInput, ThreeDOperatorAnswer>;
  };
}

/**
 * The client shell's half of the 3D panel, registered by the client
 * before the panel loads (store/register-3d-host): session and the
 * server blender API above. Shell components (ColorPicker,
 * NumericInput, FormErrorSummary, PanelSidebar, PanelStates, ui
 * button/input/progress) and shell functions (account mirror,
 * caught-error, account locale, form errors, theme, toolbar,
 * content keys) live in @dockflow/lib and are imported directly.
 * Every member has a signed-out / local-only default, so the panel
 * degrades before/without registration (core boots with the plugin
 * absent).
 */
export interface ThreeDHost {
  useSession: () => { data: ThreeDSession | null | undefined; isPending: boolean };
  useThreeDApi: () => ThreeDApi;
}
