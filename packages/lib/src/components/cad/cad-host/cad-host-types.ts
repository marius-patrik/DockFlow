import type {
  CadCamTool,
  CadDesign,
  CadRecomputeResult,
  CadSheetMetalRule,
  CadSimulationResult,
  CadSolveResult,
} from '@dockflow/lib/cad/cad-types';
import type { CadSimulationLoad } from '@dockflow/lib/cad/cad-types/part-03';
import type { CadAddIn } from '@dockflow/lib/cad/customisation-types';
import type { CadAnimationAction, CadRenderGalleryEntry } from '@dockflow/lib/cad/render-types';
import type { CadFlatPattern, CadNestingResult } from '@dockflow/lib/cad/sheet-metal';
import type { UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';

/** Signed-in user the CAD panel gate needs. */
export interface CadSession {
  user: { id: string; name?: string | null; email?: string | null };
}

/**
 * One server query procedure the panel calls through React Query:
 * the client registers the real tRPC procedure, whose queryOptions /
 * queryKey keep the cache keys identical to the shell's. Input is
 * the procedure's own options object; output shapes are declared
 * below for the fields the panel reads, and the client glue asserts
 * every declared procedure name against the real router, so drift
 * fails typecheck at registration, never at runtime.
 */
export interface CadQueryProcedure<Input, Output> {
  queryOptions: (
    input?: Input | undefined,
    options?: Partial<UseQueryOptions<Output, Error, Output, readonly unknown[]>>,
  ) => UseQueryOptions<Output, Error, Output, readonly unknown[]> & {
    queryKey: readonly unknown[];
  };
  queryKey: (input?: Partial<Input>) => readonly unknown[];
}

/** One server mutation procedure, same registration contract as queries. */
export interface CadMutationProcedure<Input, Output> {
  mutationOptions: (
    options?: UseMutationOptions<Output, Error, Input | void>,
  ) => UseMutationOptions<Output, Error, Input | void>;
}

/**
 * Procedure input: the server procedure's own options object, named
 * per procedure in the router; the client glue asserts each
 * procedure exists.
 */
export type CadInput = Record<string, unknown>;

/** cad.list entry; the panel opens the first design by id. */
export interface CadDesignListItem {
  id: number;
  name: string;
  updatedAt: string;
}

/** cad.get / cad.create answer: the opened design. */
export interface CadDesignAnswer {
  id: number;
  name: string;
  document: CadDesign;
  updatedAt: string;
}

/** cad.save answer; the panel keeps the new version stamp. */
export interface CadSaveAnswer {
  updatedAt: string;
}

/** cad.importStep answer: recompute result plus the imported name. */
export type CadImportStepAnswer = CadRecomputeResult & { name: string };

/** cad.kernelStatus answer: whether the OCCT kernel is installed. */
export interface CadKernelStatusAnswer {
  installed: boolean;
}

/** cad.exportStep answer: STEP bytes, base64. */
export interface CadExportStepAnswer {
  dataBase64: string;
}

/** Export/import report nested in a cad answer (fields the panel reads). */
export interface CadReportAnswer {
  bends?: number;
  warnings?: string[];
  triangles?: number;
  volumeMm3?: number;
  files?: string[];
  rows?: unknown[];
  entities?: number;
  format: string;
  label: string;
  kind: string;
  unit: string;
  unitSource: string;
  bodies?: Array<{ name: string; color?: string; material?: string; triangles: number }>;
  layers?: Array<{ name: string; entities: number }>;
  watertight?: boolean;
  openEdges?: number;
  oldAreaMm2: number;
  newAreaMm2: number;
  fits: boolean;
  boardAreaMm2: number;
  componentCount: number;
  tallestTopMm: number;
  tallestBottomMm: number;
  minWallClearanceMm: number | null;
  wallViolations: CadAnswer[];
  keepOutViolations: CadAnswer[];
  outlineViolations: CadAnswer[];
  stale: boolean;
  [key: string]: unknown;
}

/**
 * Answer of a cad catalogue / report / operator procedure: the
 * server engines return the operation's own fields (catalogue
 * summary, job state, previews, exports, reports, collaboration /
 * documents / versioning records). Fields are declared for every
 * member the panel reads; nested engine objects recurse through
 * this shape and the index signature keeps engine-specific extras
 * reachable without a cast.
 */
export interface CadAnswer {
  a: string;
  action: CadAnimationAction;
  activeComponent: string | null;
  activity: CadAnswer[];
  actual: string;
  addIn: CadAddIn;
  allowanceTable: CadAnswer;
  applied: string[];
  area: CadAnswer;
  authorName: string;
  axis: string;
  b: string;
  base64: string;
  baseUpdatedAt: string;
  bendRadius: CadAnswer;
  bendTableCsv: string;
  bends: CadAnswer[];
  boardAreaMm2: number;
  body: string;
  bom: CadAnswer[];
  buildHeightMm: number;
  bytes: CadAnswer;
  camRegenerations: CadAnswer[];
  candidates: CadAnswer[];
  checks: CadAnswer[];
  clearanceMm: number;
  clearanceWarnings: CadAnswer[];
  colour: string;
  commands: CadAnswer[];
  comment: string;
  comments: CadAnswer[];
  completeFraction: number;
  configurationExports: CadAnswer[];
  conflicts: CadAnswer[];
  content: string;
  correctionFactor: number;
  createdAt: string;
  cutLengthMm: number;
  cutting: CadAnswer;
  dataBase64: string;
  decoder: string;
  definitionId: string;
  definitionName: string;
  density: CadAnswer;
  description: string;
  designName: string;
  designUpdatedAt: string;
  designs: CadAnswer[];
  deviation: CadAnswer;
  diagnostics: string[];
  diff: CadAnswer;
  distance: number;
  document: CadDesign;
  done: number;
  drawingExports: CadAnswer[];
  dxf: CadAnswer;
  elementCentres: CadAnswer;
  elementSizeMm: CadAnswer;
  elements: number;
  email: string;
  enabled: boolean;
  error: string;
  errorPercent: number;
  errors: CadAnswer[];
  estimatedHours: number;
  expiresAt: string;
  extensions: CadAnswer[];
  extents: CadAnswer;
  features: CadAnswer[];
  featuresAdded: CadAnswer[];
  featuresChanged: CadAnswer[];
  featuresRemoved: CadAnswer[];
  filename: string;
  format: string;
  formats: CadAnswer[];
  from: string;
  galleryEntry: CadRenderGalleryEntry;
  gcode: string;
  generated: CadAnswer;
  gougeVolumeMm3: number;
  guestAccess: string;
  hasPassword: boolean;
  holes: CadAnswer[];
  html: string;
  id: string | number;
  identical: boolean;
  idf: CadAnswer[];
  image: CadAnswer;
  item: string;
  jacobianWarnings: CadAnswer;
  jobId: string;
  json: string;
  kFactor: CadAnswer;
  keepOut: string;
  keepOutViolations: CadAnswer[];
  kerfMm: number;
  kind: number | string;
  label: string;
  layerCount: number;
  layerHeightMm: number;
  links: CadAnswer[];
  loads: CadAnswer[];
  lock: CadAnswer;
  manufacturerSearch: CadAnswer;
  markup: CadAnswer[];
  mass: CadAnswer & { volume: number; centroid: [number, number, number] };
  massGrams: number;
  material: string;
  materialId: string;
  maxAspectRatio: CadAnswer;
  maxDeviationMm: number;
  mesh: CadAnswer;
  meta: CadAnswer;
  metaChanged: CadAnswer[];
  milestone: string;
  mime: string;
  minWallClearanceMm: number;
  name: string;
  nesting: CadAnswer;
  newAreaMm2: number;
  nodePositions: CadAnswer;
  nodes: number;
  note: string;
  offer: boolean;
  offsetDeltaMm: number[];
  oldAreaMm2: number;
  operationId: string;
  orientation: CadAnswer;
  outOfDateCount: number;
  outline: Array<[number, number]>;
  outlineViolations: CadAnswer[];
  output: CadAnswer[];
  ownerName: string;
  parametersAdded: CadAnswer[];
  parametersChanged: CadAnswer[];
  parametersRemoved: CadAnswer[];
  parts: CadAnswer[];
  pass: boolean;
  pdfBase64: string;
  permissions: CadAnswer;
  placements: CadAnswer[];
  presence: CadAnswer[];
  progress: number;
  quantity: number;
  recent: CadAnswer[];
  reference: string;
  references: CadAnswer[];
  reliefDepth: CadAnswer;
  reliefShape: CadAnswer;
  reliefWidth: CadAnswer;
  remainingVolumeMm3: number;
  replies: CadAnswer[];
  report: CadReportAnswer;
  residualMm: number;
  resolved: boolean;
  results: CadAnswer[];
  rmsDeviationMm: number;
  role: string;
  rotationDeg: number;
  rule: CadAnswer;
  selection: string[];
  selector: CadSimulationLoad['selector'];
  share: boolean;
  shares: CadAnswer[];
  sheetId: string;
  sheets: CadAnswer[];
  sheetsSvg: string[];
  sheetsUsed: number;
  size: number;
  sizes: string[];
  speedMmMin: number;
  standard: string;
  standardParts: CadAnswer[];
  status: string;
  statusNote: string;
  step: CadAnswer;
  stockVerification: CadAnswer[];
  study: CadAnswer;
  studyId: string;
  summary: string & CadAnswer;
  supportPillars: CadAnswer[];
  supportVolumeMm3: number;
  tallestBottomMm: number;
  tallestTopMm: number;
  target: CadAnswer;
  text: CadAnswer;
  thickness: number;
  threeMfBase64: string;
  thumbnailSvg: string;
  timeSeconds: number;
  to: string;
  tolerance: number;
  toolListCsv: string;
  tools: CadCamTool[];
  total: number;
  type: string;
  unit: string;
  unitSource: string;
  units: CadAnswer;
  updatedAt: string;
  usedBy: CadAnswer[];
  userId: string;
  userName: string;
  utilisation: number;
  value: string;
  version: number;
  versions: CadAnswer[];
  volumeMm3: number;
  wallViolations: CadAnswer[];
  warning: string;
  warnings: string[];
  writer: string;
  [key: string]: unknown;
}

/** collaboration.state answer: comments carry string ids. */
export interface CadCollaborationStateAnswer extends CadAnswer {
  comments: Array<CadAnswer & { id: string }>;
}

/** documents.library answer: designs/recent carry numeric ids. */
export interface CadDocumentsLibraryAnswer extends CadAnswer {
  designs: Array<CadAnswer & { id: number }>;
  recent: Array<CadAnswer & { id: number }>;
}

/** sheetMetalFlatPattern answer: pattern plus nesting result. */
export type CadFlatPatternAnswer = CadFlatPattern & { nesting: CadNestingResult | null };

/** PCB board shape the electronics engine reads (plugin-pcb Board,
 * injected through the host so cad never imports plugin-pcb). */
export interface CadPcbBoard {
  thickness: number;
  footprints: Array<{
    reference: string;
    value: string;
    libId: string;
    x: number;
    y: number;
    angle: number;
    layer: string;
    courtyardWidth: number;
    courtyardHeight: number;
  }>;
}

/** One exported PCB file (plugin-pcb OutputFile shape). */
export interface CadPcbOutputFile {
  filename: string;
  content: string;
}

/** PCB functions the electronics engine calls, injected by the
 * client (and the server cad router) from @dockflow/plugin-pcb. */
export interface CadPcbHelpers {
  boardOutline: (board: CadPcbBoard) => Array<[number, number]>;
  componentHeight: (libId: string) => number;
  exportIdf: (board: CadPcbBoard, projectName?: string) => CadPcbOutputFile[];
  exportStep: (board: CadPcbBoard, projectName?: string) => CadPcbOutputFile;
}

/** Music accessibility helpers the cad accessibility engine reuses
 * (one implementation app-wide), injected by the client (and the
 * server cad router) from the music-accessibility module. */
export interface CadMusicHelpers {
  contrastRatio: (a: string, b: string) => number;
  hexToRgb: (hex: string) => { r: number; g: number; b: number } | null;
  reducedMotionDecision: (
    pref: 'system' | 'reduced' | 'full',
    systemReduced: boolean,
  ) => { reduced: boolean; fpsCap: number };
  nextListIndex: (current: number, key: string, count: number, pageSize?: number) => number;
  typeaheadIndex: (labels: string[], query: string, from?: number) => number;
}

/** Declared answer per cad procedure (20 queries, 92 mutations). */
export interface CadOutputs {
  camJob: CadAnswer;
  generativeJob: CadAnswer;
  get: CadDesignAnswer;
  kernelStatus: CadKernelStatusAnswer;
  list: { items: CadDesignListItem[]; nextCursor: string | null };
  renderJob: CadAnswer;
  sheetMetalRules: CadSheetMetalRule[];
  animationCaptureJoint: CadAnswer;
  animationFrame: CadAnswer;
  animationPublish: CadAnswer;
  assemblyAnalysis: CadAnswer;
  batchPlan: CadAnswer;
  camAdditive: CadAnswer;
  camCancel: CadAnswer;
  camCutting: CadAnswer;
  camExportTools: CadAnswer;
  camImportTools: CadAnswer;
  camInspection: CadAnswer;
  camPost: CadAnswer;
  camProbeOffset: CadAnswer;
  camSetupSheet: CadAnswer;
  camSimulate: CadAnswer;
  camStart: CadAnswer;
  create: CadDesignAnswer;
  customisationAddIn: CadAnswer;
  drawingExport: CadAnswer;
  drawingGenerate: CadAnswer;
  drawingPrintCheck: CadAnswer;
  drawingRenumberBalloons: CadAnswer;
  electronicsCooling: CadAnswer;
  electronicsExchange: CadAnswer;
  electronicsFit: CadAnswer;
  electronicsImportBoard: CadAnswer;
  electronicsOutline: CadAnswer;
  electronicsPullOutline: CadAnswer;
  exportStep: CadExportStepAnswer;
  generativeCancel: CadAnswer;
  generativeOutcomeToDesign: CadAnswer;
  generativeStart: CadAnswer;
  importStep: CadImportStepAnswer;
  recompute: CadRecomputeResult;
  renderCancel: CadAnswer;
  renderScene: CadAnswer;
  renderStart: CadAnswer;
  renderTurntable: CadAnswer;
  save: CadSaveAnswer;
  scriptRun: CadAnswer;
  sheetMetalFlatPattern: CadFlatPatternAnswer;
  simulationConvergence: Array<Record<string, unknown>>;
  simulationReport: CadAnswer;
  simulationSolve: CadSimulationResult;
  solveSketch: CadSolveResult;
  verificationRun: CadAnswer;
  collaboration: {
    notifications: {
      items: {
        designId: number;
        commentId: string;
        createdAt: string;
        authorName: string;
        body: string;
      }[];
    };
    sharedWithMe: CadAnswer[];
    state: CadCollaborationStateAnswer;
    commentAdd: CadAnswer;
    commentDelete: CadAnswer;
    commentReply: CadAnswer;
    commentResolve: CadAnswer;
    createLink: CadAnswer;
    lockAcquire: CadAnswer;
    lockRelease: CadAnswer;
    offlineSync: CadAnswer;
    presence: CadAnswer;
    revokeLink: CadAnswer;
    revokeShare: CadAnswer;
    setShareRole: CadAnswer;
    share: CadAnswer;
  };
  documents: {
    library: CadDocumentsLibraryAnswer;
    recoveryStatus: CadAnswer;
    clearRecent: CadAnswer;
    createFromTemplate: CadDesignAnswer;
    open: CadDesignAnswer;
    purge: CadAnswer;
    recoveryDiscard: CadAnswer;
    recoveryRestore: CadDesignAnswer;
    recoverySave: CadAnswer;
    removeFromRecent: CadAnswer;
    restore: CadAnswer;
    saveCopy: CadDesignAnswer;
    setPinned: CadAnswer;
    trash: CadAnswer;
    updateMeta: CadAnswer;
  };
  export: {
    catalogue: CadAnswer;
    batch: CadAnswer;
    bom: CadAnswer;
    camSetupSheet: CadAnswer;
    drawingPdf: CadAnswer;
    flatPattern: CadAnswer;
    model: CadAnswer;
    parameters: CadAnswer;
    simulationReport: CadAnswer;
    sketchDxf: CadAnswer;
  };
  import: {
    catalogue: CadAnswer;
    insertComponent: CadAnswer;
    insertStandardPart: CadAnswer;
    inspect: CadAnswer;
    intoDesign: CadAnswer;
  };
  versioning: {
    compare: CadAnswer;
    list: CadAnswer;
    mergePreview: CadAnswer;
    preview: CadDesignAnswer;
    references: CadAnswer;
    whereUsed: CadAnswer;
    annotate: CadAnswer;
    branch: CadDesignAnswer;
    merge: CadDesignAnswer;
    pinReference: CadAnswer;
    restore: CadDesignAnswer;
    snapshot: CadAnswer;
    updateReferences: CadAnswer;
  };
}

/**
 * Server cad API the panel syncs through (React Query shape
 * preserved so call sites keep trpc.cad.*). The client registers
 * the tRPC-backed implementation; the plugin never imports the
 * client, the auth client or the router type (multipackage
 * dependency direction).
 */
export interface CadApi {
  cad: {
    camJob: CadQueryProcedure<CadInput, CadOutputs['camJob']>;
    generativeJob: CadQueryProcedure<CadInput, CadOutputs['generativeJob']>;
    get: CadQueryProcedure<CadInput, CadOutputs['get']>;
    kernelStatus: CadQueryProcedure<CadInput, CadOutputs['kernelStatus']>;
    list: CadQueryProcedure<CadInput, CadOutputs['list']>;
    renderJob: CadQueryProcedure<CadInput, CadOutputs['renderJob']>;
    sheetMetalRules: CadQueryProcedure<CadInput, CadOutputs['sheetMetalRules']>;
    animationCaptureJoint: CadMutationProcedure<CadInput, CadOutputs['animationCaptureJoint']>;
    animationFrame: CadMutationProcedure<CadInput, CadOutputs['animationFrame']>;
    animationPublish: CadMutationProcedure<CadInput, CadOutputs['animationPublish']>;
    assemblyAnalysis: CadMutationProcedure<CadInput, CadOutputs['assemblyAnalysis']>;
    batchPlan: CadMutationProcedure<CadInput, CadOutputs['batchPlan']>;
    camAdditive: CadMutationProcedure<CadInput, CadOutputs['camAdditive']>;
    camCancel: CadMutationProcedure<CadInput, CadOutputs['camCancel']>;
    camCutting: CadMutationProcedure<CadInput, CadOutputs['camCutting']>;
    camExportTools: CadMutationProcedure<CadInput, CadOutputs['camExportTools']>;
    camImportTools: CadMutationProcedure<CadInput, CadOutputs['camImportTools']>;
    camInspection: CadMutationProcedure<CadInput, CadOutputs['camInspection']>;
    camPost: CadMutationProcedure<CadInput, CadOutputs['camPost']>;
    camProbeOffset: CadMutationProcedure<CadInput, CadOutputs['camProbeOffset']>;
    camSetupSheet: CadMutationProcedure<CadInput, CadOutputs['camSetupSheet']>;
    camSimulate: CadMutationProcedure<CadInput, CadOutputs['camSimulate']>;
    camStart: CadMutationProcedure<CadInput, CadOutputs['camStart']>;
    create: CadMutationProcedure<CadInput, CadOutputs['create']>;
    customisationAddIn: CadMutationProcedure<CadInput, CadOutputs['customisationAddIn']>;
    drawingExport: CadMutationProcedure<CadInput, CadOutputs['drawingExport']>;
    drawingGenerate: CadMutationProcedure<CadInput, CadOutputs['drawingGenerate']>;
    drawingPrintCheck: CadMutationProcedure<CadInput, CadOutputs['drawingPrintCheck']>;
    drawingRenumberBalloons: CadMutationProcedure<CadInput, CadOutputs['drawingRenumberBalloons']>;
    electronicsCooling: CadMutationProcedure<CadInput, CadOutputs['electronicsCooling']>;
    electronicsExchange: CadMutationProcedure<CadInput, CadOutputs['electronicsExchange']>;
    electronicsFit: CadMutationProcedure<CadInput, CadOutputs['electronicsFit']>;
    electronicsImportBoard: CadMutationProcedure<CadInput, CadOutputs['electronicsImportBoard']>;
    electronicsOutline: CadMutationProcedure<CadInput, CadOutputs['electronicsOutline']>;
    electronicsPullOutline: CadMutationProcedure<CadInput, CadOutputs['electronicsPullOutline']>;
    exportStep: CadMutationProcedure<CadInput, CadOutputs['exportStep']>;
    generativeCancel: CadMutationProcedure<CadInput, CadOutputs['generativeCancel']>;
    generativeOutcomeToDesign: CadMutationProcedure<
      CadInput,
      CadOutputs['generativeOutcomeToDesign']
    >;
    generativeStart: CadMutationProcedure<CadInput, CadOutputs['generativeStart']>;
    importStep: CadMutationProcedure<CadInput, CadOutputs['importStep']>;
    recompute: CadMutationProcedure<CadInput, CadOutputs['recompute']>;
    renderCancel: CadMutationProcedure<CadInput, CadOutputs['renderCancel']>;
    renderScene: CadMutationProcedure<CadInput, CadOutputs['renderScene']>;
    renderStart: CadMutationProcedure<CadInput, CadOutputs['renderStart']>;
    renderTurntable: CadMutationProcedure<CadInput, CadOutputs['renderTurntable']>;
    save: CadMutationProcedure<CadInput, CadOutputs['save']>;
    scriptRun: CadMutationProcedure<CadInput, CadOutputs['scriptRun']>;
    sheetMetalFlatPattern: CadMutationProcedure<CadInput, CadOutputs['sheetMetalFlatPattern']>;
    simulationConvergence: CadMutationProcedure<CadInput, CadOutputs['simulationConvergence']>;
    simulationReport: CadMutationProcedure<CadInput, CadOutputs['simulationReport']>;
    simulationSolve: CadMutationProcedure<CadInput, CadOutputs['simulationSolve']>;
    solveSketch: CadMutationProcedure<CadInput, CadOutputs['solveSketch']>;
    verificationRun: CadMutationProcedure<CadInput, CadOutputs['verificationRun']>;
    collaboration: {
      notifications: CadQueryProcedure<CadInput, CadOutputs['collaboration']['notifications']>;
      sharedWithMe: CadQueryProcedure<CadInput, CadOutputs['collaboration']['sharedWithMe']>;
      state: CadQueryProcedure<CadInput, CadOutputs['collaboration']['state']>;
      commentAdd: CadMutationProcedure<CadInput, CadOutputs['collaboration']['commentAdd']>;
      commentDelete: CadMutationProcedure<CadInput, CadOutputs['collaboration']['commentDelete']>;
      commentReply: CadMutationProcedure<CadInput, CadOutputs['collaboration']['commentReply']>;
      commentResolve: CadMutationProcedure<CadInput, CadOutputs['collaboration']['commentResolve']>;
      createLink: CadMutationProcedure<CadInput, CadOutputs['collaboration']['createLink']>;
      lockAcquire: CadMutationProcedure<CadInput, CadOutputs['collaboration']['lockAcquire']>;
      lockRelease: CadMutationProcedure<CadInput, CadOutputs['collaboration']['lockRelease']>;
      offlineSync: CadMutationProcedure<CadInput, CadOutputs['collaboration']['offlineSync']>;
      presence: CadMutationProcedure<CadInput, CadOutputs['collaboration']['presence']>;
      revokeLink: CadMutationProcedure<CadInput, CadOutputs['collaboration']['revokeLink']>;
      revokeShare: CadMutationProcedure<CadInput, CadOutputs['collaboration']['revokeShare']>;
      setShareRole: CadMutationProcedure<CadInput, CadOutputs['collaboration']['setShareRole']>;
      share: CadMutationProcedure<CadInput, CadOutputs['collaboration']['share']>;
    };
    documents: {
      library: CadQueryProcedure<CadInput, CadOutputs['documents']['library']>;
      recoveryStatus: CadQueryProcedure<CadInput, CadOutputs['documents']['recoveryStatus']>;
      clearRecent: CadMutationProcedure<CadInput, CadOutputs['documents']['clearRecent']>;
      createFromTemplate: CadMutationProcedure<
        CadInput,
        CadOutputs['documents']['createFromTemplate']
      >;
      open: CadMutationProcedure<CadInput, CadOutputs['documents']['open']>;
      purge: CadMutationProcedure<CadInput, CadOutputs['documents']['purge']>;
      recoveryDiscard: CadMutationProcedure<CadInput, CadOutputs['documents']['recoveryDiscard']>;
      recoveryRestore: CadMutationProcedure<CadInput, CadOutputs['documents']['recoveryRestore']>;
      recoverySave: CadMutationProcedure<CadInput, CadOutputs['documents']['recoverySave']>;
      removeFromRecent: CadMutationProcedure<CadInput, CadOutputs['documents']['removeFromRecent']>;
      restore: CadMutationProcedure<CadInput, CadOutputs['documents']['restore']>;
      saveCopy: CadMutationProcedure<CadInput, CadOutputs['documents']['saveCopy']>;
      setPinned: CadMutationProcedure<CadInput, CadOutputs['documents']['setPinned']>;
      trash: CadMutationProcedure<CadInput, CadOutputs['documents']['trash']>;
      updateMeta: CadMutationProcedure<CadInput, CadOutputs['documents']['updateMeta']>;
    };
    export: {
      catalogue: CadQueryProcedure<CadInput, CadOutputs['export']['catalogue']>;
      batch: CadMutationProcedure<CadInput, CadOutputs['export']['batch']>;
      bom: CadMutationProcedure<CadInput, CadOutputs['export']['bom']>;
      camSetupSheet: CadMutationProcedure<CadInput, CadOutputs['export']['camSetupSheet']>;
      drawingPdf: CadMutationProcedure<CadInput, CadOutputs['export']['drawingPdf']>;
      flatPattern: CadMutationProcedure<CadInput, CadOutputs['export']['flatPattern']>;
      model: CadMutationProcedure<CadInput, CadOutputs['export']['model']>;
      parameters: CadMutationProcedure<CadInput, CadOutputs['export']['parameters']>;
      simulationReport: CadMutationProcedure<CadInput, CadOutputs['export']['simulationReport']>;
      sketchDxf: CadMutationProcedure<CadInput, CadOutputs['export']['sketchDxf']>;
    };
    import: {
      catalogue: CadQueryProcedure<CadInput, CadOutputs['import']['catalogue']>;
      insertComponent: CadMutationProcedure<CadInput, CadOutputs['import']['insertComponent']>;
      insertStandardPart: CadMutationProcedure<
        CadInput,
        CadOutputs['import']['insertStandardPart']
      >;
      inspect: CadMutationProcedure<CadInput, CadOutputs['import']['inspect']>;
      intoDesign: CadMutationProcedure<CadInput, CadOutputs['import']['intoDesign']>;
    };
    versioning: {
      compare: CadQueryProcedure<CadInput, CadOutputs['versioning']['compare']>;
      list: CadQueryProcedure<CadInput, CadOutputs['versioning']['list']>;
      mergePreview: CadQueryProcedure<CadInput, CadOutputs['versioning']['mergePreview']>;
      preview: CadQueryProcedure<CadInput, CadOutputs['versioning']['preview']>;
      references: CadQueryProcedure<CadInput, CadOutputs['versioning']['references']>;
      whereUsed: CadQueryProcedure<CadInput, CadOutputs['versioning']['whereUsed']>;
      annotate: CadMutationProcedure<CadInput, CadOutputs['versioning']['annotate']>;
      branch: CadMutationProcedure<CadInput, CadOutputs['versioning']['branch']>;
      merge: CadMutationProcedure<CadInput, CadOutputs['versioning']['merge']>;
      pinReference: CadMutationProcedure<CadInput, CadOutputs['versioning']['pinReference']>;
      restore: CadMutationProcedure<CadInput, CadOutputs['versioning']['restore']>;
      snapshot: CadMutationProcedure<CadInput, CadOutputs['versioning']['snapshot']>;
      updateReferences: CadMutationProcedure<
        CadInput,
        CadOutputs['versioning']['updateReferences']
      >;
    };
  };
}

/**
 * The shell's half of the CAD panel, registered before the panel
 * loads (client store/register-cad-host; the server cad router
 * registers the pcb/music helpers for the functions engine):
 * session, the server cad API above, and the injected pcb/music
 * helpers the electronics/accessibility functions call. Shell
 * components (ColorPicker, NumericInput, FormErrorSummary,
 * PanelSidebar, PanelStates, ConflictChooser, ui button/input/
 * progress) and shell functions (account mirror, caught-error,
 * account locale, form errors, keybindings, omit-undefined,
 * resolve-conflict-choice, toolbar, content keys) live in
 * @dockflow/lib and are imported directly. Every member has a
 * signed-out / local-only default, so the panel degrades
 * before/without registration (core boots with the plugin absent);
 * unregistered procedures and helpers error typed.
 */
export interface CadHost {
  useSession: () => { data: CadSession | null | undefined; isPending: boolean };
  useCadApi: () => CadApi;
  pcb: CadPcbHelpers;
  music: CadMusicHelpers;
}
