import type {
  CadApi,
  CadHost,
  CadMutationProcedure,
  CadQueryProcedure,
} from '@dockflow/lib/components/cad/cad-host/cad-host-types';

/** Unregistered query: pending forever is wrong, so it errors typed. */
function unregisteredQuery<Input, Output>(): CadQueryProcedure<Input, Output> {
  return {
    queryOptions: () => ({
      queryKey: ['cad-host-unregistered'],
      queryFn: async (): Promise<Output> => {
        throw new Error('Cad host is not registered');
      },
    }),
    queryKey: () => ['cad-host-unregistered'],
  } as CadQueryProcedure<Input, Output>;
}

function unregisteredMutation<Input, Output>(): CadMutationProcedure<Input, Output> {
  return {
    mutationOptions: (options) => ({
      ...options,
      mutationFn: async (): Promise<Output> => {
        throw new Error('Cad host is not registered');
      },
    }),
  } as CadMutationProcedure<Input, Output>;
}

function unregisteredHelper(name: string): never {
  throw new Error(`Cad host is not registered (${name})`);
}

const unregisteredApi: CadApi = {
  cad: {
    camJob: unregisteredQuery(),
    generativeJob: unregisteredQuery(),
    get: unregisteredQuery(),
    kernelStatus: unregisteredQuery(),
    list: unregisteredQuery(),
    renderJob: unregisteredQuery(),
    sheetMetalRules: unregisteredQuery(),
    animationCaptureJoint: unregisteredMutation(),
    animationFrame: unregisteredMutation(),
    animationPublish: unregisteredMutation(),
    assemblyAnalysis: unregisteredMutation(),
    batchPlan: unregisteredMutation(),
    camAdditive: unregisteredMutation(),
    camCancel: unregisteredMutation(),
    camCutting: unregisteredMutation(),
    camExportTools: unregisteredMutation(),
    camImportTools: unregisteredMutation(),
    camInspection: unregisteredMutation(),
    camPost: unregisteredMutation(),
    camProbeOffset: unregisteredMutation(),
    camSetupSheet: unregisteredMutation(),
    camSimulate: unregisteredMutation(),
    camStart: unregisteredMutation(),
    create: unregisteredMutation(),
    customisationAddIn: unregisteredMutation(),
    drawingExport: unregisteredMutation(),
    drawingGenerate: unregisteredMutation(),
    drawingPrintCheck: unregisteredMutation(),
    drawingRenumberBalloons: unregisteredMutation(),
    electronicsCooling: unregisteredMutation(),
    electronicsExchange: unregisteredMutation(),
    electronicsFit: unregisteredMutation(),
    electronicsImportBoard: unregisteredMutation(),
    electronicsOutline: unregisteredMutation(),
    electronicsPullOutline: unregisteredMutation(),
    exportStep: unregisteredMutation(),
    generativeCancel: unregisteredMutation(),
    generativeOutcomeToDesign: unregisteredMutation(),
    generativeStart: unregisteredMutation(),
    importStep: unregisteredMutation(),
    recompute: unregisteredMutation(),
    renderCancel: unregisteredMutation(),
    renderScene: unregisteredMutation(),
    renderStart: unregisteredMutation(),
    renderTurntable: unregisteredMutation(),
    save: unregisteredMutation(),
    scriptRun: unregisteredMutation(),
    sheetMetalFlatPattern: unregisteredMutation(),
    simulationConvergence: unregisteredMutation(),
    simulationReport: unregisteredMutation(),
    simulationSolve: unregisteredMutation(),
    solveSketch: unregisteredMutation(),
    verificationRun: unregisteredMutation(),
    collaboration: {
      notifications: unregisteredQuery(),
      sharedWithMe: unregisteredQuery(),
      state: unregisteredQuery(),
      commentAdd: unregisteredMutation(),
      commentDelete: unregisteredMutation(),
      commentReply: unregisteredMutation(),
      commentResolve: unregisteredMutation(),
      createLink: unregisteredMutation(),
      lockAcquire: unregisteredMutation(),
      lockRelease: unregisteredMutation(),
      offlineSync: unregisteredMutation(),
      presence: unregisteredMutation(),
      revokeLink: unregisteredMutation(),
      revokeShare: unregisteredMutation(),
      setShareRole: unregisteredMutation(),
      share: unregisteredMutation(),
    },
    documents: {
      library: unregisteredQuery(),
      recoveryStatus: unregisteredQuery(),
      clearRecent: unregisteredMutation(),
      createFromTemplate: unregisteredMutation(),
      open: unregisteredMutation(),
      purge: unregisteredMutation(),
      recoveryDiscard: unregisteredMutation(),
      recoveryRestore: unregisteredMutation(),
      recoverySave: unregisteredMutation(),
      removeFromRecent: unregisteredMutation(),
      restore: unregisteredMutation(),
      saveCopy: unregisteredMutation(),
      setPinned: unregisteredMutation(),
      trash: unregisteredMutation(),
      updateMeta: unregisteredMutation(),
    },
    export: {
      catalogue: unregisteredQuery(),
      batch: unregisteredMutation(),
      bom: unregisteredMutation(),
      camSetupSheet: unregisteredMutation(),
      drawingPdf: unregisteredMutation(),
      flatPattern: unregisteredMutation(),
      model: unregisteredMutation(),
      parameters: unregisteredMutation(),
      simulationReport: unregisteredMutation(),
      sketchDxf: unregisteredMutation(),
    },
    import: {
      catalogue: unregisteredQuery(),
      insertComponent: unregisteredMutation(),
      insertStandardPart: unregisteredMutation(),
      inspect: unregisteredMutation(),
      intoDesign: unregisteredMutation(),
    },
    versioning: {
      compare: unregisteredQuery(),
      list: unregisteredQuery(),
      mergePreview: unregisteredQuery(),
      preview: unregisteredQuery(),
      references: unregisteredQuery(),
      whereUsed: unregisteredQuery(),
      annotate: unregisteredMutation(),
      branch: unregisteredMutation(),
      merge: unregisteredMutation(),
      pinReference: unregisteredMutation(),
      restore: unregisteredMutation(),
      snapshot: unregisteredMutation(),
      updateReferences: unregisteredMutation(),
    },
  },
};

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const cadHostState: { host: CadHost } = {
  host: {
    useSession: () => ({ data: null, isPending: false }),
    useCadApi: () => unregisteredApi,
    pcb: {
      boardOutline: () => unregisteredHelper('pcb.boardOutline'),
      componentHeight: () => unregisteredHelper('pcb.componentHeight'),
      exportIdf: () => unregisteredHelper('pcb.exportIdf'),
      exportStep: () => unregisteredHelper('pcb.exportStep'),
    },
    music: {
      contrastRatio: () => unregisteredHelper('music.contrastRatio'),
      hexToRgb: () => unregisteredHelper('music.hexToRgb'),
      reducedMotionDecision: () => unregisteredHelper('music.reducedMotionDecision'),
      nextListIndex: () => unregisteredHelper('music.nextListIndex'),
      typeaheadIndex: () => unregisteredHelper('music.typeaheadIndex'),
    },
  },
};
