import type {
  ThreeDApi,
  ThreeDHost,
  ThreeDMutationProcedure,
  ThreeDQueryProcedure,
} from './3d-host-types';

/** Unregistered query: pending forever is wrong, so it errors typed. */
function unregisteredQuery<Input, Output>(): ThreeDQueryProcedure<Input, Output> {
  return {
    queryOptions: () => ({
      queryKey: ['3d-host-unregistered'],
      queryFn: async (): Promise<Output> => {
        throw new Error('3D host is not registered');
      },
    }),
    queryKey: () => ['3d-host-unregistered'],
    queryFilter: () => ({ queryKey: ['3d-host-unregistered'] }),
  } as ThreeDQueryProcedure<Input, Output>;
}

function unregisteredMutation<Input, Output>(): ThreeDMutationProcedure<Input, Output> {
  return {
    mutationOptions: (options) => ({
      ...options,
      mutationFn: async (): Promise<Output> => {
        throw new Error('3D host is not registered');
      },
    }),
  } as ThreeDMutationProcedure<Input, Output>;
}

const unregisteredApi: ThreeDApi = {
  blender: {
    addConstraint: unregisteredMutation(),
    addModifier: unregisteredMutation(),
    addObject: unregisteredMutation(),
    animationOperator: unregisteredMutation(),
    applyModifier: unregisteredMutation(),
    armatureOperator: unregisteredMutation(),
    bake: unregisteredMutation(),
    bakeAll: unregisteredMutation(),
    brushAssetDelete: unregisteredMutation(),
    brushAssetSave: unregisteredMutation(),
    convertTextToCurve: unregisteredMutation(),
    convertToMesh: unregisteredMutation(),
    create: unregisteredMutation(),
    curveOperator: unregisteredMutation(),
    deleteObject: unregisteredMutation(),
    duplicateModifier: unregisteredMutation(),
    duplicateObject: unregisteredMutation(),
    exportGltf: unregisteredQuery(),
    geometryNodeOperator: unregisteredMutation(),
    get: unregisteredQuery(),
    greasePencilOperator: unregisteredMutation(),
    imageCreate: unregisteredMutation(),
    imageOperator: unregisteredMutation(),
    imageUpdate: unregisteredMutation(),
    imageUpload: unregisteredMutation(),
    importGltf: unregisteredMutation(),
    inputOperator: unregisteredMutation(),
    latticeOperator: unregisteredMutation(),
    lightTreeOperator: unregisteredMutation(),
    list: unregisteredQuery(),
    materialAssignFaces: unregisteredMutation(),
    materialCreate: unregisteredMutation(),
    materialNodeOperator: unregisteredMutation(),
    materialOperator: unregisteredMutation(),
    materialSlot: unregisteredMutation(),
    materialUpdate: unregisteredMutation(),
    meshOperator: unregisteredMutation(),
    metaballOperator: unregisteredMutation(),
    moveConstraint: unregisteredMutation(),
    moveModifier: unregisteredMutation(),
    nodeGroupOperator: unregisteredMutation(),
    paintOperator: unregisteredMutation(),
    paintSlotOperator: unregisteredMutation(),
    paintStroke: unregisteredMutation(),
    particleOperator: unregisteredMutation(),
    performanceOperator: unregisteredMutation(),
    physicsOperator: unregisteredMutation(),
    pointCloudOperator: unregisteredMutation(),
    removeConstraint: unregisteredMutation(),
    removeModifier: unregisteredMutation(),
    renderOperator: unregisteredMutation(),
    save: unregisteredMutation(),
    scriptingOperator: unregisteredMutation(),
    sculptFaceSetOperator: unregisteredMutation(),
    sculptFilter: unregisteredMutation(),
    sculptHide: unregisteredMutation(),
    sculptMaskBy: unregisteredMutation(),
    sculptMaskOperator: unregisteredMutation(),
    sculptMultires: unregisteredMutation(),
    sculptRemesh: unregisteredMutation(),
    sculptStroke: unregisteredMutation(),
    sculptTrim: unregisteredMutation(),
    sequencerOperator: unregisteredMutation(),
    surfaceOperator: unregisteredMutation(),
    textFonts: unregisteredQuery(),
    texturePaintStroke: unregisteredMutation(),
    trackingOperator: unregisteredMutation(),
    updateCamera: unregisteredMutation(),
    updateConstraint: unregisteredMutation(),
    updateCurve: unregisteredMutation(),
    updateEmpty: unregisteredMutation(),
    updateLattice: unregisteredMutation(),
    updateLight: unregisteredMutation(),
    updateMetaball: unregisteredMutation(),
    updateModifier: unregisteredMutation(),
    updatePointCloud: unregisteredMutation(),
    updateSpeaker: unregisteredMutation(),
    updateSurface: unregisteredMutation(),
    updateText: unregisteredMutation(),
    updateVolume: unregisteredMutation(),
    uvMap: unregisteredMutation(),
    uvOperator: unregisteredMutation(),
    uvSeams: unregisteredMutation(),
    uvUnwrap: unregisteredMutation(),
    vertexGroup: unregisteredMutation(),
    volumeOperator: unregisteredMutation(),
    workspacesOperator: unregisteredMutation(),
    worldOperator: unregisteredMutation(),
  },
};

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const threeDHostState: { host: ThreeDHost } = {
  host: {
    useSession: () => ({ data: null, isPending: false }),
    useThreeDApi: () => unregisteredApi,
  },
};
