import type { UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';
import type { ImageProcedureTypesPart01 } from './image-procedure-types-part-01';
import type { ImageProcedureTypesPart02 } from './image-procedure-types-part-02';
import type { ImageProcedureTypesPart03 } from './image-procedure-types-part-03';
import type { ImageProcedureTypesPart04 } from './image-procedure-types-part-04';
import type { ImageProcedureTypesPart05 } from './image-procedure-types-part-05';
import type { ImageProcedureTypesPart06 } from './image-procedure-types-part-06';
import type { ImageProcedureTypesPart07 } from './image-procedure-types-part-07';
import type { ImageProcedureTypesPart08 } from './image-procedure-types-part-08';
import type { ImageProcedureTypesPart09 } from './image-procedure-types-part-09';
import type { ImageProcedureTypesPart10 } from './image-procedure-types-part-10';
import type { ImageProcedureTypesPart11 } from './image-procedure-types-part-11';

/**
 * Server image API the Image panel syncs through: every procedure
 * the panel calls, named as in the image router, with input/output
 * types projected from that router. The client registers the
 * tRPC-backed implementation; the plugin never imports the client,
 * the auth client or the router type (multipackage dependency
 * direction, issue #319).
 */
export type ImageProcedureTypes = ImageProcedureTypesPart01 &
  ImageProcedureTypesPart02 &
  ImageProcedureTypesPart03 &
  ImageProcedureTypesPart04 &
  ImageProcedureTypesPart05 &
  ImageProcedureTypesPart06 &
  ImageProcedureTypesPart07 &
  ImageProcedureTypesPart08 &
  ImageProcedureTypesPart09 &
  ImageProcedureTypesPart10 &
  ImageProcedureTypesPart11;
export type ImageInputs = {
  [K in keyof ImageProcedureTypes]: ImageProcedureTypes[K]['input'];
};
export type ImageOutputs = {
  [K in keyof ImageProcedureTypes]: ImageProcedureTypes[K]['output'];
type QueryInput<Input> = Input extends void
  ? (input?: Input, options?: { enabled?: boolean; staleTime?: number }) => never
  : undefined extends Input
    ? (input?: Input, options?: { enabled?: boolean; staleTime?: number }) => never
    : (input: Input, options?: { enabled?: boolean; staleTime?: number }) => never;
export interface ImageQueryProcedure<Input, Output> {
  queryOptions: (
    ...args: Parameters<QueryInput<Input>>
  ) => UseQueryOptions<Output, Error, Output, readonly unknown[]>;
  queryKey: (input?: Input) => readonly unknown[];
}
export interface ImageMutationProcedure<Input, Output> {
  mutationOptions: (options?: {
    onSuccess?: (data: Output, variables: Input) => unknown;
    onError?: (error: { message: string }, variables: Input) => unknown;
  }) => UseMutationOptions<Output, Error, Input>;
export type ImageTrpc = {
  image: {
    [K in keyof ImageProcedureTypes]: ImageProcedureTypes[K]['kind'] extends 'query'
      ? ImageQueryProcedure<ImageProcedureTypes[K]['input'], ImageProcedureTypes[K]['output']>
      : ImageMutationProcedure<ImageProcedureTypes[K]['input'], ImageProcedureTypes[K]['output']>;
  };
export type ImageClient = {
      ? {
          query: (
            input: ImageProcedureTypes[K]['input'],
          ) => Promise<ImageProcedureTypes[K]['output']>;
        }
      : {
          mutate: (
        };
import type { ToolOptionField } from '../../functions/image-options';
import type { ImagePreferences } from '../../functions/image-workspace/part-01';

/** Signed-in user the Image panel gate needs. */
export interface ImageSession {
  user: { id: string; name?: string | null; email?: string | null };
}

/**
 * The client shell's half of the Image panel, registered by the
 * client before the panel loads (store/register-image-host):
 * session and the server image API. Every member has a signed-out /
 * unregistered default, so the panel degrades before registration
 * and core boots with the plugin absent.
 */
export interface ImageHost {
  useSession: () => { data: ImageSession | null | undefined };
  useTrpc: () => ImageTrpc;
  useClient: () => ImageClient;
  language: () => string;
 * One server query procedure the panel calls through React Query:
 * the client registers the real tRPC procedure, whose queryOptions /
 * queryKey keep the cache keys identical to the shell's. Input is
 * the procedure's own options object; output shapes are declared
 * below for the fields the panel reads, and the client glue asserts
 * every declared procedure name against the real router, so drift
 * fails typecheck at registration, never at runtime.
export interface ImageQueryProcedure<Input, Output> {
  queryOptions: (
    input?: Input | undefined,
    options?: Partial<UseQueryOptions<Output, Error, Output, readonly unknown[]>>,
  ) => UseQueryOptions<Output, Error, Output, readonly unknown[]> & {
    queryKey: readonly unknown[];
  };
  queryKey: (input?: Partial<Input>) => readonly unknown[];
}

/** One server mutation procedure, same registration contract as queries. */
export interface ImageMutationProcedure<Input, Output> {
  mutationOptions: (
    options?: UseMutationOptions<Output, Error, Input | void>,
  ) => UseMutationOptions<Output, Error, Input | void>;
/** Imperative image query (tRPC client shape), same contract. */
export interface ImageClientProcedure<Output> {
  query: (input?: ImageInput) => Promise<Output>;
/**
 * Procedure input: the server procedure's own options object, named
 * per procedure in the router; the client glue asserts each
 * procedure exists.
export type ImageInput = Record<string, unknown>;
/** One image layer as image.get returns it (fields the panel reads). */
export interface ImageLayerAnswer {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  blendMode: string;
  pngBase64: string;
  maskPngBase64?: string | null | undefined;
  maskEnabled?: boolean | undefined;
  kind?: string | undefined;
  clipped?: boolean | undefined;
  fillOpacity?: number | undefined;
  groupId?: string | null | undefined;
  groupName?: string | undefined;
  locked?: boolean | undefined;
  colorLabel?: string | null | undefined;
  altText?: string | null | undefined;
  placed?:
    | {
        linked: boolean;
        sourceName: string;
        sourceRef?: string | undefined;
        sourceHash?: string | undefined;
        sourceWidth: number;
        sourceHeight: number;
        rect: { x: number; y: number; width: number; height: number; rotation: number };
      }
    | undefined;
  generative?:
        prompt?: string | undefined;
        seed?: number | undefined;
        variations: ImageAnswer[];
        variationIndex?: number | undefined;
  styles?: Record<string, unknown> | undefined;
  smartFilters?: { id: string; filter: string; enabled: boolean }[] | undefined;
  [key: string]: unknown;
/** image.get answer: the opened document (fields the panel reads). */
export interface ImageDocumentAnswer {
  width: number;
  height: number;
  layers: ImageLayerAnswer[];
  updatedAt: string;
  resolution?: number | undefined;
  selection?:
        kind: string;
        x: number;
        y: number;
        width: number;
        height: number;
        inverted?: boolean | undefined;
        feather?: number | undefined;
        points?: { x: number; y: number }[] | undefined;
        maskAlphaBase64?: string | undefined;
    | null
  comps?: { id: string; name: string }[] | undefined;
  colorMode?: string | undefined;
  bitDepth?: number | undefined;
  profile?: string | undefined;
  proof?: { simulate: string } | null | undefined;
  paths?: { id: string; name: string }[] | undefined;
  countGroups?: { id: string; name: string; marks: { x: number; y: number }[] }[] | undefined;
  snapshots?: { id: string; name: string }[] | undefined;
  measurementScale?: Record<string, unknown> | null | undefined;
/** image.list entry; the panel opens the first document by id. */
export interface ImageListItem {
/** image.composite answer: the rendered document bitmap. */
export interface ImageCompositeAnswer {
  dataBase64: string;
/** image.workspaceState answer: workspace + preferences state. */
export interface ImageWorkspaceStateAnswer {
  state: { preferences: ImagePreferences; locked: boolean } & Record<string, boolean>;
  active: { id: string; name: string; builtin: boolean; panels: string[] };
  workspaces: ImageAnswer[];
  panels: ImageAnswer[];
  preferenceDiffs: ImageAnswer[];
  shortcutConflicts: ImageAnswer[];
export type ImageOptionsAnswer = ImageAnswer[] & { nonLinear: boolean; states: number };
export type ImagePermissions = string[] & { share: boolean };
export type ImageConflicts = ImageAnswer[] & { shellConflicts: ImageAnswer[] };
 * Answer of an image catalogue / report / verify / operator
 * procedure: the server engines return the edited document plus the
 * operation's own fields (catalogue summary + cases, verify
 * passed/total/results, previews, exports, reports). Fields are
 * declared for every member the panel reads; nested engine objects
 * recurse through this shape and the index signature keeps
 * engine-specific extras reachable without a cast. HDR/ICC colour
 * answers (workingSpace, profile, proof presets, embedded-profile
 * exports) are declared here exactly as the panel reads them.
export interface ImageAnswer {
  a: number;
  aaNormal: boolean;
  aaaNormal: boolean;
  actionSets: ImageAnswer[];
  actions: ImageAnswer[];
  active: ImageAnswer;
  added: number;
  adjustment: ImageAnswer;
  adjustmentLayers: ImageAnswer[];
  adjustmentTypes: ImageAnswer[];
  after: ImageAnswer;
  altText: string;
  amount: number;
  angleDeg: number;
  announceLayerChanges: boolean;
  announceToolChanges: boolean;
  announcements: ImageAnswer[];
  apiVersion: string;
  area: ImageAnswer;
  areas: ImageAnswer[];
  assets: ImageAnswer[];
  audio: ImageAnswer;
  author: string;
  authorName: string;
  automation: ImageAnswer;
  availability: ImageAnswer;
  available: number;
  b: number;
  backing: string;
  base64: string;
  before: ImageAnswer;
  bend: number;
  bins: number[];
  bitDepth: number;
  body: string;
  builtin: boolean;
  bySurface: ImageAnswer;
  bytes: number;
  c: number;
  cachePyramid: ImageAnswer;
  canvas: ImageAnswer;
  cases: ImageAnswer[];
  catalogueFilters: ImageAnswer[];
  category: string;
  centreWeight: number;
  changedPixels: number;
  channel: string;
  char: string;
  checksum: string;
  choices: string[];
  clipped: boolean;
  clippedAdjustments: number;
  clippedHighlightPct: number;
  clippedLayers: number;
  clippedShadowPct: number;
  clips: ImageAnswer[];
  cmyk: ImageAnswer;
  coEditing: string;
  codepoint: number;
  color: string;
  colour: ImageAnswer;
  colourBlindProof: string;
  colourMode: string;
  colours: ImageAnswer[];
  cols: number;
  command: string;
  commands: ImageAnswer[];
  comments: ImageAnswer;
  composite: ImageAnswer;
  configured: boolean;
  conflicts: ImageConflicts;
  content: string;
  contentBounds: ImageAnswer;
  contourSegments: number;
  controls: ImageAnswer[];
  copyrightNotice: string;
  copyrightStatus: string;
  cornerWeight: number;
  count: number;
  coverage: number;
  coveragePct: number;
  createdAt: string;
  cropAspects: number;
  cropRect: ImageAnswer;
  css: string;
  csv: string;
  cursorSize: number;
  dabs: number;
  dataSetIssues: ImageAnswer[];
  dataSets: ImageAnswer[];
  decision: ImageAnswer;
  delayMs: number;
  description: string;
  detail: string;
  diagnosis: ImageAnswer;
  diagnostics: ImageAnswer[];
  dialogs: ImageAnswer[];
  displayKeys: string;
  doc: ImageAnswer;
  documentBytes: number;
  documentId: string;
  droplets: ImageAnswer[];
  duotonePngBase64: string;
  durationSec: number;
  editLog: ImageAnswer;
  editLogEntries: number;
  efficiencyPercent: number;
  email: string;
  enabled: boolean;
  engineVersion: string;
  entries: ImageAnswer[];
  errors: ImageAnswer[];
  estimatedPsdBytes: number;
  evidence: string;
  exifBytes: number;
  expiresAt: string;
  exposure: ImageAnswer;
  extensions: string[];
  failed: number;
  family: string;
  features: ImageAnswer[];
  fields: ImageAnswer[];
  files: ImageAnswer[];
  fillOpacity: number;
  filter: ImageAnswer;
  filters: ImageAnswer[];
  findings: ImageAnswer[];
  focusCoverage: number;
  focusRingWidth: number;
  folder: string;
  folderName: string;
  fonts: ImageAnswer[];
  formFactor: string;
  format: string;
  formats: ImageAnswer[];
  frameLayers: ImageAnswer[];
  frames: ImageAnswer[];
  frequencyLpi: number;
  futureStates: number;
  g: number;
  galleryFilters: ImageAnswer[];
  gifBase64: string;
  glyphs: ImageAnswer[];
  gpuStatus: string;
  gray: string;
  group: string;
  groups: ImageAnswer[];
  handled: string;
  hasSelection: boolean;
  hex: string;
  highContrast: boolean;
  histogram: ImageAnswer;
  historyBytes: number;
  hit: ImageAnswer;
  hooks: ImageAnswer[];
  index: number;
  info: ImageAnswer;
  ink: ImageAnswer;
  invites: ImageAnswer[];
  iptcBytes: number;
  issue: string;
  itemCount: number;
  items: ImageAnswer[];
  job: ImageAnswer;
  jobs: ImageAnswer[];
  join: string;
  k: number;
  keptFields: ImageAnswer;
  keyboard: ImageAnswer;
  keyboardOnlyHints: boolean;
  keyframes: ImageAnswer[];
  keys: string;
  keywords: ImageAnswer[];
  kind: string;
  kys: string;
  l: number;
  lab: ImageAnswer;
  label: string;
  lastEdit: number;
  layer: string;
  layerBounds: ImageAnswer;
  layerCount: number;
  layerId: string;
  layerKinds: ImageAnswer[];
  layerName: string;
  layers: ImageAnswer[];
  layersChecked: number;
  layout: string;
  length: number;
  lensProfiles: number;
  level: number;
  libraries: number;
  library: Record<string, ImageAnswer[]>;
  libraryItems: number;
  license: string;
  links: ImageAnswer[];
  load: number;
  locale: 'cs' | 'en' | 'sk';
  lock: ImageAnswer;
  log: string[];
  logical: number;
  luminance: number[];
  m: number;
  manifest: ImageAnswer;
  map: ImageAnswer;
  maskedAdjustments: number;
  maskedLayers: number;
  matches: ImageAnswer[];
  maxInkPct: number;
  mean: number;
  meanAfter: number;
  meanBefore: number;
  meanColour: number[];
  meanDelta: number;
  meanInkPct: number;
  meanTonePct: number;
  median: number;
  megapixels: number;
  members: ImageAnswer[];
  memoryBudgetBytes: number;
  menu: string;
  message: string;
  mime: string;
  mimeType: string;
  minus: ImageAnswer[];
  minus2Ev: string;
  mip: ImageAnswer;
  mipLevels: ImageAnswer[];
  mismatch: ImageAnswer;
  mixer: ImageAnswer;
  modal: boolean;
  mode: string;
  models: ImageAnswer[];
  moved: number;
  muted: boolean;
  nonDestructive: ImageAnswer;
  nonLinear: boolean;
  note: string;
  notes: string;
  obj: string;
  object: string;
  offCanvas: boolean;
  offline: boolean;
  onion: ImageAnswer[];
  onionSkin: ImageAnswer;
  operations: string[];
  options: ImageOptionsAnswer;
  outOfGamutPct: number;
  overLimitPct: number;
  overflow: ImageAnswer[];
  overprintPngBase64: string;
  palette: ImageAnswer[];
  paletteByHue: ImageAnswer[];
  paletteByLuminance: ImageAnswer[];
  paletteSize: number;
  panelTextScale: number;
  paragraphType: ImageAnswer;
  partial: string;
  pass: boolean;
  passed: number;
  paths: ImageAnswer;
  peers: ImageAnswer[];
  pendingInvites: number;
  perimeter: ImageAnswer;
  permissions: string[];
  persisted: Record<string, unknown>;
  pixels: number;
  placed: ImageAnswer[];
  plates: ImageAnswer[];
  plugins: ImageAnswer[];
  plus: ImageAnswer[];
  plus2Ev: string;
  pointType: ImageAnswer;
  policies: ImageAnswer[];
  policy: ImageAnswer;
  preciseCursor: boolean;
  precision: ImageAnswer;
  preferences: ImagePreferences;
  presence: ImageAnswer;
  presentLabel: string;
  preset: string;
  preview: string;
  previewPngBase64: string;
  probes: Record<string, ImageAnswer>;
  procedure: string;
  procedures: string[];
  profile: ImageAnswer;
  progress: number;
  promptHistory: ImageAnswer[];
  proofPngBase64: string;
  proofPresets: ImageAnswer[];
  proofs: ImageAnswer[];
  provenance: ImageAnswer;
  provider: ImageAnswer;
  queuedOps: ImageAnswer[];
  r: number;
  ranges: ImageAnswer;
  rasterLayers: ImageAnswer[];
  ratio: number;
  reEditableCount: number;
  read: boolean;
  reason: string;
  recent: ImageAnswer[];
  records: ImageAnswer;
  recovery: ImageAnswer;
  rect: ImageAnswer;
  redeemCount: number;
  redoDepth: number;
  redoStates: ImageAnswer[];
  reducedMotion: string;
  renamed: string[];
  replies: ImageAnswer[];
  representation: string;
  reservoirAfter: ImageAnswer;
  reservoirBefore: ImageAnswer;
  resolved: boolean;
  restoreTo: ImageAnswer;
  result: ImageAnswer;
  results: ImageAnswer[];
  revealAll: ImageAnswer;
  revokedAt: string;
  rgb: ImageAnswer;
  richBlackPct: number;
  role: string;
  rows: number;
  rtlMirroring: boolean;
  sampleSets: ImageAnswer[];
  samples: ImageAnswer[];
  sampling: ImageAnswer;
  scanner: ImageAnswer;
  scratch: ImageAnswer;
  scratchBytes: number;
  scratchDisk: string;
  scripts: ImageAnswer[];
  section: string;
  sections: ImageAnswer[];
  seed: number;
  seq: number;
  session: string[];
  set: string;
  sets: ImageAnswer[];
  setting: string;
  severity: string;
  shape: string;
  shapeLayers: ImageAnswer[];
  shapePngBase64: string;
  share: boolean;
  sharedByMe: number;
  sharedWithMe: number;
  shellConflicts: ImageAnswer[];
  shortcut: string;
  shortcuts: ImageAnswer[];
  size: number;
  skinToneCoverage: number;
  slider: string;
  snapshots: ImageAnswer[];
  source: string;
  sources: ImageAnswer[];
  spotPlates: string[];
  stack: ImageAnswer[];
  stamped: number;
  startSec: number;
  state: ImageAnswer;
  stateLabels: ImageAnswer[];
  states: number;
  stats: ImageAnswer;
  status: string;
  statusOnly: number;
  stddev: number;
  steps: ImageAnswer[];
  styles: string[];
  summary: ImageSummary;
  surface: string;
  svgPath: string;
  sync: ImageAnswer;
  text: string;
  textLayers: ImageAnswer[];
  textPngBase64: string;
  thumbnail: ImageAnswer;
  thumbnailSize: string;
  tiles: ImageAnswer;
  timeline: ImageAnswer;
  title: string;
  toFixed: boolean;
  token: string;
  tool: string;
  tools: ImageAnswer[];
  total: number;
  totalMb: number;
  totalMemoryBytes: number;
  trappedPixels: number;
  tutorials: ImageAnswer[];
  type: string;
  types: string[];
  uiFontScale: number;
  uncompressedBytes: number;
  undoDepth: number;
  undoStates: ImageAnswer[];
  unit: string;
  unresolved: number;
  validation: ImageAnswer;
  variables: ImageAnswer[];
  version: string;
  versions: ImageAnswer[];
  videoBase64: string;
  visibility: string;
  visibleLayers: number;
  warnings: string[];
  warp: ImageAnswer;
  wia: string;
  widthPt: number;
  widthPx: number;
  withProcedures: number;
  workingSpace: ImageAnswer;
  write: boolean;
  x: number;
  xmpBytes: number;
  y: number;
  zeroEv: string;
  zoomScale: number;
export interface ImageSummary {
  handled: number;
  partial: number;
  cases: number;
  sources: number;
  panels: number;
  controls: number;
  areas: number;
  members: number;
  tools: number;
  groups: number;
  bySurface: { canvas: number; section: number; status: number };
export interface ImageCollaborationAnswer {
  state: {
    comments: ImageAnswer[];
    versions: ImageAnswer[];
    invites: ImageAnswer[];
    links: ImageAnswer[];
    sync: { offline: boolean; message: string; queuedOps: ImageAnswer[] };
    [key: string]: unknown;
  comments: { unresolved: number; total: number };
  sync: { message: string };
  presence: ImageAnswer[];
  lock: ImageAnswer | null;
  permissions: { share: boolean };
 * Declared output of every image procedure the panel calls
 * (324 procedures: 127 React Query queries,
 * 190 mutations, 7 imperative queries), named as in
 * the image router.
export interface ImageOutputs {
  accessibilityPrefs: ImageAnswer;
  acquireEditLock: ImageAnswer;
  activateFont: ImageAnswer;
  addAdjustmentLayer: ImageAnswer;
  addColorSampler: ImageAnswer;
  addComment: ImageAnswer;
  addCountMark: ImageAnswer;
  addFillLayer: ImageAnswer;
  addFrame: ImageAnswer;
  addFrameLayer: ImageAnswer;
  addLayer: ImageAnswer;
  addMask: ImageAnswer;
  addShapeLayer: ImageAnswer;
  addTextLayer: ImageAnswer;
  addVideoClip: ImageAnswer;
  adjust: ImageAnswer;
  adjustmentsCatalogue: ImageAnswer;
  adjustmentsPreview: ImageAnswer;
  adjustmentsReport: ImageAnswer;
  aiGenerativeExpand: ImageAnswer;
  aiGenerativeFill: ImageAnswer;
  aiModels: ImageAnswer;
  aiNeuralFilter: ImageAnswer;
  aiProvenance: ImageAnswer;
  aiProviderGenerate: ImageAnswer;
  aiRemoveBackground: ImageAnswer;
  aiSelect: ImageAnswer;
  aiSelectVariation: ImageAnswer;
  aiSkyReplace: ImageAnswer;
  aiUpscale: ImageAnswer;
  applyComp: ImageAnswer;
  applyCubeLut: ImageAnswer;
  applyDataSet: ImageAnswer;
  applyFilter: ImageAnswer;
  applyFrame: ImageAnswer;
  applyMask: ImageAnswer;
  assignProfile: ImageAnswer;
  automationState: ImageAnswer;
  backgroundExport: ImageAnswer;
  batchProcess: ImageAnswer;
  blendPreview: ImageAnswer;
  brushStroke: ImageAnswer;
  cancelEngineJob: ImageAnswer;
  clearMeasurements: ImageAnswer;
  collaborationState: ImageCollaborationAnswer;
  colourCatalogue: ImageAnswer;
  colourReport: {
    workingSpace: ImageAnswer;
    profile: ImageAnswer | null;
    mismatch: ImageAnswer;
    proofPresets: ImageAnswer[];
    policy: { rgb: string; cmyk: string; gray: string };
  composite: ImageCompositeAnswer;
  contactSheet: ImageAnswer;
  contentAwareFill: ImageAnswer;
  contrastCheck: ImageAnswer;
  convertMode: ImageAnswer;
  convertProfile: ImageAnswer;
  convertToSmartObject: ImageAnswer;
  create: ImageAnswer;
  createComp: ImageAnswer;
  createCountGroup: ImageAnswer;
  createFrameAnimation: ImageAnswer;
  createShareLink: ImageAnswer;
  createSnapshot: ImageAnswer;
  crop: ImageAnswer;
  defineVariable: ImageAnswer;
  deleteCloudVersion: ImageAnswer;
  deleteColorSampler: ImageAnswer;
  deleteComment: ImageAnswer;
  deleteFrame: ImageAnswer;
  deleteLayer: ImageAnswer;
  deleteMask: ImageAnswer;
  deletePath: ImageAnswer;
  deleteSmartFilter: ImageAnswer;
  deleteSnapshot: ImageAnswer;
  deleteWorkspace: ImageAnswer;
  describeDocument: ImageAnswer;
  detailCatalogue: ImageAnswer;
  detailProofPreview: ImageAnswer;
  detailReport: ImageAnswer;
  dialogCatalogue: ImageAnswer;
  documentChecksum: ImageAnswer;
  documentFonts: { status: ImageAnswer[] };
  documentHealth: ImageAnswer;
  duplicateLayer: ImageAnswer;
  edgeCatalogue: ImageAnswer;
  engineJobResult: ImageAnswer;
  engineJobs: ImageAnswer;
  engineReport: ImageAnswer;
  exportActionSet: ImageAnswer;
  exportArtboards: ImageAnswer;
  exportAs: ImageAnswer;
  exportColourLookup: ImageAnswer;
  exportColourTable: ImageAnswer;
  exportCubeLut: ImageAnswer;
  exportDataSets: ImageAnswer;
  exportExtrasCatalogue: ImageAnswer;
  exportFormat: ImageAnswer;
  exportGif: ImageAnswer;
  exportImage: ImageAnswer;
  exportLayerComps: ImageAnswer;
  exportLayersToFiles: ImageAnswer;
  exportPaths: ImageAnswer;
  exportPdf: ImageAnswer;
  exportPdfX: ImageAnswer;
  exportPng: ImageAnswer;
  exportPresetFile: { content: string; mime: string; filename: string; count: number };
  exportShortcutSet: ImageAnswer;
  exportSwatches: ImageAnswer;
  exportVideo: ImageAnswer;
  exportWithMetadata: { base64: string; bytes: number; keptFields: string[] };
  exportWithProfile: { base64: string; bytes: number; profileName: string; profileBytes: number };
  fidelityReport: ImageAnswer;
  fill: ImageAnswer;
  filterCatalogue: {
    filters: ImageAnswer[];
    summary: Omit<ImageSummary, 'groups'> & {
      total: number;
      groups: { group: string; count: number }[];
    };
  filtersCatalogue: ImageAnswer;
  filtersPreview: ImageAnswer;
  filtersReport: ImageAnswer;
  flatten: ImageAnswer;
  flattenFramesIntoLayers: ImageAnswer;
  flushOfflineQueue: ImageAnswer;
  focusStack: ImageAnswer;
  formatCatalogue: ImageAnswer;
  framePreview: ImageAnswer;
  generatorCatalogue: ImageAnswer;
  generatorPlan: ImageAnswer;
  get: ImageDocumentAnswer;
  glyphs: ImageAnswer;
  gradient: ImageAnswer;
  halftonePlate: ImageAnswer;
  heightfieldObj: ImageAnswer;
  historyBrush: ImageAnswer;
  historyCatalogue: ImageAnswer;
  historyJump: ImageAnswer;
  historyPreview: ImageAnswer;
  historyReport: ImageAnswer;
  historyState: ImageAnswer;
  homeScreen: ImageAnswer;
  imageSizeEstimate: ImageAnswer;
  importActionSet: ImageAnswer;
  importCatalogue: ImageAnswer;
  importDataSets: ImageAnswer;
  importFormat: ImageAnswer;
  importImage: ImageAnswer;
  importImageFromUrl: ImageAnswer;
  importPresetFile: ImageAnswer;
  interactiveCatalogue: ImageAnswer;
  interactiveReport: ImageAnswer;
  invertMask: ImageAnswer;
  invertSelection: ImageAnswer;
  inviteToEdit: ImageAnswer;
  journal: ImageAnswer;
  keyboardCommands: ImageAnswer;
  layersCatalogue: ImageAnswer;
  layersReport: ImageAnswer;
  licenseStock: ImageAnswer;
  list: ImageListItem[];
  loadIntoStack: ImageAnswer;
  measureDistance: ImageAnswer;
  measureSelection: ImageAnswer;
  measurementLog: ImageAnswer;
  menuCatalogue: ImageAnswer;
  mergeDown: ImageAnswer;
  mergeHdr: ImageAnswer;
  metadataCatalogue: ImageAnswer;
  metadataReport: ImageAnswer;
  mixerStroke: ImageAnswer;
  moveLayer: ImageAnswer;
  normalMapLayer: ImageAnswer;
  openPsd: ImageAnswer;
  openSample: ImageAnswer;
  optimizeAnimation: ImageAnswer;
  packageDocument: ImageAnswer;
  paintingCatalogue: ImageAnswer;
  paintingPreview: ImageAnswer;
  paintingReport: ImageAnswer;
  pasteClipboardImage: ImageAnswer;
  patch: ImageAnswer;
  pathToSelection: ImageAnswer;
  pdfPresentation: ImageAnswer;
  performanceReadout: ImageAnswer;
  photomerge: ImageAnswer;
  picturePackage: ImageAnswer;
  placeImage: ImageAnswer;
  placeStock: ImageAnswer;
  playAction: ImageAnswer;
  pluginLifecycle: ImageAnswer;
  prepressCatalogue: ImageAnswer;
  prepressReport: ImageAnswer;
  presenceHeartbeat: ImageAnswer;
  presetApplyPlan: { summary: string };
  presetCatalogue: ImageAnswer;
  presetContentOp: ImageAnswer;
  presetContentState: {
    state: { items: ImageAnswer[]; groups: Record<string, string[]>; thumbnailSize: string };
  presetLibrary: ImageAnswer;
  presetManager: ImageAnswer;
  proofPreview: ImageAnswer;
  purgeHistory: ImageAnswer;
  queueOfflineOperation: ImageAnswer;
  quickExport: ImageAnswer;
  rasterizeLayer: ImageAnswer;
  rawDevelop: ImageAnswer;
  rawHistogram: ImageAnswer;
  rawPanelCatalogue: ImageAnswer;
  rawPresets: ImageAnswer[];
  rawReset: ImageAnswer;
  rawSavePreset: ImageAnswer;
  rawSnapshot: ImageAnswer;
  recordJournal: ImageAnswer;
  recordSelectionMeasurement: ImageAnswer;
  recoverOpen: ImageAnswer;
  redeemShareLink: ImageAnswer;
  redo: ImageAnswer;
  refineSelection: ImageAnswer;
  releaseEditLock: ImageAnswer;
  removeClip: ImageAnswer;
  renderMip: ImageAnswer;
  renderTile: ImageAnswer;
  replacePlacedContents: ImageAnswer;
  replyComment: ImageAnswer;
  resetPreferences: ImageAnswer;
  resetToolOptions: ImageAnswer;
  resetWorkspace: ImageAnswer;
  resizeCanvas: ImageAnswer;
  resizeImage: ImageAnswer;
  resolveComment: ImageAnswer;
  respondToInvite: ImageAnswer;
  restoreCloudVersion: ImageAnswer;
  restoreSnapshot: ImageAnswer;
  retouchCatalogue: ImageAnswer;
  retouchPreview: ImageAnswer;
  retouchReport: ImageAnswer;
  retouchStroke: ImageAnswer;
  reverseFrames: ImageAnswer;
  revokeInvite: ImageAnswer;
  revokeShareLink: ImageAnswer;
  rotate: ImageAnswer;
  runGenerators: ImageAnswer;
  runScript: ImageAnswer;
  sampleColor: { hex: string };
  sampleContent: {
    tutorials: { id: string; title: string; level: string; steps: string[] }[];
    samples: ImageAnswer[];
  samplerReadouts: ImageAnswer[];
  saveAccessibilityPrefs: ImageAnswer;
  saveAutomation: ImageAnswer;
  saveCloudVersion: ImageAnswer;
  saveForWeb: ImageAnswer;
  savePreferences: ImageAnswer;
  savePsd: ImageAnswer;
  saveToolOptions: ImageAnswer;
  saveWorkspace: ImageAnswer;
  scriptApiCatalogue: ImageAnswer;
  searchStock: ImageAnswer;
  selectionCatalogue: ImageAnswer;
  selectionReport: ImageAnswer;
  selectionToPath: ImageAnswer;
  setActiveWorkspace: ImageAnswer;
  setAltText: ImageAnswer;
  setAudioTrack: ImageAnswer;
  setFrameDelay: ImageAnswer;
  setGeneratorsEnabled: ImageAnswer;
  setHistoryOptions: ImageAnswer;
  setKeyframe: ImageAnswer;
  setLayerStyle: ImageAnswer;
  setMeasurementScale: ImageAnswer;
  setOfflineMode: ImageAnswer;
  setProof: ImageAnswer;
  setSelection: ImageAnswer;
  setTimeline: ImageAnswer;
  setWorkspaceFlags: ImageAnswer;
  shareLibrary: ImageAnswer;
  sharedLibraries: ImageAnswer[];
  sharedWithMe: ImageAnswer[];
  shortcutCatalogue: ImageAnswer;
  splitClipAt: ImageAnswer;
  stackStatistics: ImageAnswer;
  stampVisible: ImageAnswer;
  stockLicenseStatus: ImageAnswer;
  strokePath: ImageAnswer;
  teamWorkspace: ImageAnswer;
  timelineState: ImageAnswer;
  toggleWorkspacePanel: ImageAnswer;
  toolBehaviour: ImageAnswer;
  toolInventory: ImageAnswer;
  toolOptionsCatalogue: {
    tools: { tool: string; group: string; status: string; fields: ToolOptionField[] }[];
  toolOptionsState: ImageAnswer;
  transformCatalogue: ImageAnswer;
  transformLayer: ImageAnswer;
  transformReport: ImageAnswer;
  trapPreview: ImageAnswer;
  trim: ImageAnswer;
  tweenFrames: ImageAnswer;
  typeShapeCatalogue: ImageAnswer;
  typeShapePreview: ImageAnswer;
  typeShapeReport: ImageAnswer;
  undo: ImageAnswer;
  updateLayer: ImageAnswer;
  updateShape: ImageAnswer;
  updateSmartFilter: ImageAnswer;
  updateText: ImageAnswer;
  verificationCatalogue: ImageAnswer;
  verifyAdjustments: ImageAnswer;
  verifyColour: ImageAnswer;
  verifyDetail: ImageAnswer;
  verifyEdgeStates: ImageAnswer;
  verifyFilters: ImageAnswer;
  verifyFiltersCases: ImageAnswer;
  verifyHistory: ImageAnswer;
  verifyImport: ImageAnswer;
  verifyInteractive: ImageAnswer;
  verifyLayers: ImageAnswer;
  verifyMatrices: ImageAnswer;
  verifyMetadata: ImageAnswer;
  verifyPainting: ImageAnswer;
  verifyPrepress: ImageAnswer;
  verifyRawPanels: ImageAnswer;
  verifyRetouch: ImageAnswer;
  verifyScriptApi: ImageAnswer;
  verifySelection: ImageAnswer;
  verifyTools: ImageAnswer;
  verifyTransform: ImageAnswer;
  verifyTypeShape: ImageAnswer;
  videoFramesToLayers: ImageAnswer;
  warpPreview: ImageAnswer;
  webCompanionStatus: ImageAnswer;
  windowLevel: ImageAnswer;
  workspaceState: ImageWorkspaceStateAnswer;
 * Server image API the panel syncs through (React Query shape
 * preserved so call sites keep trpc.image.*). The client registers
 * the tRPC-backed implementation; the plugin never imports the
 * client, the auth client or the router type (multipackage
 * dependency direction).
export interface ImageApi {
  image: {
    accessibilityPrefs: ImageQueryProcedure<ImageInput, ImageOutputs['accessibilityPrefs']>;
    adjustmentsCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['adjustmentsCatalogue']>;
    adjustmentsPreview: ImageQueryProcedure<ImageInput, ImageOutputs['adjustmentsPreview']>;
    adjustmentsReport: ImageQueryProcedure<ImageInput, ImageOutputs['adjustmentsReport']>;
    aiModels: ImageQueryProcedure<ImageInput, ImageOutputs['aiModels']>;
    aiProvenance: ImageQueryProcedure<ImageInput, ImageOutputs['aiProvenance']>;
    automationState: ImageQueryProcedure<ImageInput, ImageOutputs['automationState']>;
    blendPreview: ImageQueryProcedure<ImageInput, ImageOutputs['blendPreview']>;
    collaborationState: ImageQueryProcedure<ImageInput, ImageOutputs['collaborationState']>;
    colourCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['colourCatalogue']>;
    colourReport: ImageQueryProcedure<ImageInput, ImageOutputs['colourReport']>;
    composite: ImageQueryProcedure<ImageInput, ImageOutputs['composite']>;
    describeDocument: ImageQueryProcedure<ImageInput, ImageOutputs['describeDocument']>;
    detailCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['detailCatalogue']>;
    detailProofPreview: ImageQueryProcedure<ImageInput, ImageOutputs['detailProofPreview']>;
    detailReport: ImageQueryProcedure<ImageInput, ImageOutputs['detailReport']>;
    dialogCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['dialogCatalogue']>;
    documentChecksum: ImageQueryProcedure<ImageInput, ImageOutputs['documentChecksum']>;
    documentFonts: ImageQueryProcedure<ImageInput, ImageOutputs['documentFonts']>;
    documentHealth: ImageQueryProcedure<ImageInput, ImageOutputs['documentHealth']>;
    edgeCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['edgeCatalogue']>;
    engineJobs: ImageQueryProcedure<ImageInput, ImageOutputs['engineJobs']>;
    engineReport: ImageQueryProcedure<ImageInput, ImageOutputs['engineReport']>;
    exportColourTable: ImageQueryProcedure<ImageInput, ImageOutputs['exportColourTable']>;
    exportExtrasCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['exportExtrasCatalogue']>;
    exportPresetFile: ImageQueryProcedure<ImageInput, ImageOutputs['exportPresetFile']>;
    exportWithMetadata: ImageQueryProcedure<ImageInput, ImageOutputs['exportWithMetadata']>;
    exportWithProfile: ImageQueryProcedure<ImageInput, ImageOutputs['exportWithProfile']>;
    fidelityReport: ImageQueryProcedure<ImageInput, ImageOutputs['fidelityReport']>;
    filterCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['filterCatalogue']>;
    filtersCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['filtersCatalogue']>;
    filtersPreview: ImageQueryProcedure<ImageInput, ImageOutputs['filtersPreview']>;
    filtersReport: ImageQueryProcedure<ImageInput, ImageOutputs['filtersReport']>;
    fonts: ImageQueryProcedure<ImageInput, ImageOutputs['fonts']>;
    formatCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['formatCatalogue']>;
    framePreview: ImageQueryProcedure<ImageInput, ImageOutputs['framePreview']>;
    generatorCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['generatorCatalogue']>;
    generatorPlan: ImageQueryProcedure<ImageInput, ImageOutputs['generatorPlan']>;
    get: ImageQueryProcedure<ImageInput, ImageOutputs['get']>;
    glyphs: ImageQueryProcedure<ImageInput, ImageOutputs['glyphs']>;
    halftonePlate: ImageQueryProcedure<ImageInput, ImageOutputs['halftonePlate']>;
    heightfieldObj: ImageQueryProcedure<ImageInput, ImageOutputs['heightfieldObj']>;
    historyCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['historyCatalogue']>;
    historyPreview: ImageQueryProcedure<ImageInput, ImageOutputs['historyPreview']>;
    historyReport: ImageQueryProcedure<ImageInput, ImageOutputs['historyReport']>;
    historyState: ImageQueryProcedure<ImageInput, ImageOutputs['historyState']>;
    homeScreen: ImageQueryProcedure<ImageInput, ImageOutputs['homeScreen']>;
    imageSizeEstimate: ImageQueryProcedure<ImageInput, ImageOutputs['imageSizeEstimate']>;
    importCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['importCatalogue']>;
    interactiveCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['interactiveCatalogue']>;
    interactiveReport: ImageQueryProcedure<ImageInput, ImageOutputs['interactiveReport']>;
    journal: ImageQueryProcedure<ImageInput, ImageOutputs['journal']>;
    keyboardCommands: ImageQueryProcedure<ImageInput, ImageOutputs['keyboardCommands']>;
    layersCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['layersCatalogue']>;
    layersReport: ImageQueryProcedure<ImageInput, ImageOutputs['layersReport']>;
    list: ImageQueryProcedure<ImageInput, ImageOutputs['list']>;
    measureSelection: ImageQueryProcedure<ImageInput, ImageOutputs['measureSelection']>;
    measurementLog: ImageQueryProcedure<ImageInput, ImageOutputs['measurementLog']>;
    menuCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['menuCatalogue']>;
    metadataCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['metadataCatalogue']>;
    metadataReport: ImageQueryProcedure<ImageInput, ImageOutputs['metadataReport']>;
    mixerStroke: ImageQueryProcedure<ImageInput, ImageOutputs['mixerStroke']>;
    paintingCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['paintingCatalogue']>;
    paintingPreview: ImageQueryProcedure<ImageInput, ImageOutputs['paintingPreview']>;
    paintingReport: ImageQueryProcedure<ImageInput, ImageOutputs['paintingReport']>;
    performanceReadout: ImageQueryProcedure<ImageInput, ImageOutputs['performanceReadout']>;
    prepressCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['prepressCatalogue']>;
    prepressReport: ImageQueryProcedure<ImageInput, ImageOutputs['prepressReport']>;
    presetApplyPlan: ImageQueryProcedure<ImageInput, ImageOutputs['presetApplyPlan']>;
    presetCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['presetCatalogue']>;
    presetContentState: ImageQueryProcedure<ImageInput, ImageOutputs['presetContentState']>;
    presetLibrary: ImageQueryProcedure<ImageInput, ImageOutputs['presetLibrary']>;
    rawHistogram: ImageQueryProcedure<ImageInput, ImageOutputs['rawHistogram']>;
    rawPanelCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['rawPanelCatalogue']>;
    rawPresets: ImageQueryProcedure<ImageInput, ImageOutputs['rawPresets']>;
    refineSelection: ImageQueryProcedure<ImageInput, ImageOutputs['refineSelection']>;
    retouchCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['retouchCatalogue']>;
    retouchPreview: ImageQueryProcedure<ImageInput, ImageOutputs['retouchPreview']>;
    retouchReport: ImageQueryProcedure<ImageInput, ImageOutputs['retouchReport']>;
    sampleColor: ImageQueryProcedure<ImageInput, ImageOutputs['sampleColor']>;
    sampleContent: ImageQueryProcedure<ImageInput, ImageOutputs['sampleContent']>;
    samplerReadouts: ImageQueryProcedure<ImageInput, ImageOutputs['samplerReadouts']>;
    scriptApiCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['scriptApiCatalogue']>;
    searchStock: ImageQueryProcedure<ImageInput, ImageOutputs['searchStock']>;
    selectionCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['selectionCatalogue']>;
    selectionReport: ImageQueryProcedure<ImageInput, ImageOutputs['selectionReport']>;
    sharedLibraries: ImageQueryProcedure<ImageInput, ImageOutputs['sharedLibraries']>;
    sharedWithMe: ImageQueryProcedure<ImageInput, ImageOutputs['sharedWithMe']>;
    shortcutCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['shortcutCatalogue']>;
    stockLicenseStatus: ImageQueryProcedure<ImageInput, ImageOutputs['stockLicenseStatus']>;
    teamWorkspace: ImageQueryProcedure<ImageInput, ImageOutputs['teamWorkspace']>;
    timelineState: ImageQueryProcedure<ImageInput, ImageOutputs['timelineState']>;
    toolBehaviour: ImageQueryProcedure<ImageInput, ImageOutputs['toolBehaviour']>;
    toolInventory: ImageQueryProcedure<ImageInput, ImageOutputs['toolInventory']>;
    toolOptionsCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['toolOptionsCatalogue']>;
    toolOptionsState: ImageQueryProcedure<ImageInput, ImageOutputs['toolOptionsState']>;
    transformCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['transformCatalogue']>;
    transformReport: ImageQueryProcedure<ImageInput, ImageOutputs['transformReport']>;
    trapPreview: ImageQueryProcedure<ImageInput, ImageOutputs['trapPreview']>;
    typeShapeCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['typeShapeCatalogue']>;
    typeShapePreview: ImageQueryProcedure<ImageInput, ImageOutputs['typeShapePreview']>;
    typeShapeReport: ImageQueryProcedure<ImageInput, ImageOutputs['typeShapeReport']>;
    verificationCatalogue: ImageQueryProcedure<ImageInput, ImageOutputs['verificationCatalogue']>;
    verifyAdjustments: ImageQueryProcedure<ImageInput, ImageOutputs['verifyAdjustments']>;
    verifyColour: ImageQueryProcedure<ImageInput, ImageOutputs['verifyColour']>;
    verifyDetail: ImageQueryProcedure<ImageInput, ImageOutputs['verifyDetail']>;
    verifyEdgeStates: ImageQueryProcedure<ImageInput, ImageOutputs['verifyEdgeStates']>;
    verifyFilters: ImageQueryProcedure<ImageInput, ImageOutputs['verifyFilters']>;
    verifyFiltersCases: ImageQueryProcedure<ImageInput, ImageOutputs['verifyFiltersCases']>;
    verifyHistory: ImageQueryProcedure<ImageInput, ImageOutputs['verifyHistory']>;
    verifyImport: ImageQueryProcedure<ImageInput, ImageOutputs['verifyImport']>;
    verifyInteractive: ImageQueryProcedure<ImageInput, ImageOutputs['verifyInteractive']>;
    verifyLayers: ImageQueryProcedure<ImageInput, ImageOutputs['verifyLayers']>;
    verifyMatrices: ImageQueryProcedure<ImageInput, ImageOutputs['verifyMatrices']>;
    verifyMetadata: ImageQueryProcedure<ImageInput, ImageOutputs['verifyMetadata']>;
    verifyPainting: ImageQueryProcedure<ImageInput, ImageOutputs['verifyPainting']>;
    verifyPrepress: ImageQueryProcedure<ImageInput, ImageOutputs['verifyPrepress']>;
    verifyRawPanels: ImageQueryProcedure<ImageInput, ImageOutputs['verifyRawPanels']>;
    verifyRetouch: ImageQueryProcedure<ImageInput, ImageOutputs['verifyRetouch']>;
    verifyScriptApi: ImageQueryProcedure<ImageInput, ImageOutputs['verifyScriptApi']>;
    verifySelection: ImageQueryProcedure<ImageInput, ImageOutputs['verifySelection']>;
    verifyTools: ImageQueryProcedure<ImageInput, ImageOutputs['verifyTools']>;
    verifyTransform: ImageQueryProcedure<ImageInput, ImageOutputs['verifyTransform']>;
    verifyTypeShape: ImageQueryProcedure<ImageInput, ImageOutputs['verifyTypeShape']>;
    warpPreview: ImageQueryProcedure<ImageInput, ImageOutputs['warpPreview']>;
    webCompanionStatus: ImageQueryProcedure<ImageInput, ImageOutputs['webCompanionStatus']>;
    workspaceState: ImageQueryProcedure<ImageInput, ImageOutputs['workspaceState']>;
    acquireEditLock: ImageMutationProcedure<ImageInput, ImageOutputs['acquireEditLock']>;
    activateFont: ImageMutationProcedure<ImageInput, ImageOutputs['activateFont']>;
    addAdjustmentLayer: ImageMutationProcedure<ImageInput, ImageOutputs['addAdjustmentLayer']>;
    addColorSampler: ImageMutationProcedure<ImageInput, ImageOutputs['addColorSampler']>;
    addComment: ImageMutationProcedure<ImageInput, ImageOutputs['addComment']>;
    addCountMark: ImageMutationProcedure<ImageInput, ImageOutputs['addCountMark']>;
    addFillLayer: ImageMutationProcedure<ImageInput, ImageOutputs['addFillLayer']>;
    addFrame: ImageMutationProcedure<ImageInput, ImageOutputs['addFrame']>;
    addFrameLayer: ImageMutationProcedure<ImageInput, ImageOutputs['addFrameLayer']>;
    addLayer: ImageMutationProcedure<ImageInput, ImageOutputs['addLayer']>;
    addMask: ImageMutationProcedure<ImageInput, ImageOutputs['addMask']>;
    addShapeLayer: ImageMutationProcedure<ImageInput, ImageOutputs['addShapeLayer']>;
    addTextLayer: ImageMutationProcedure<ImageInput, ImageOutputs['addTextLayer']>;
    addVideoClip: ImageMutationProcedure<ImageInput, ImageOutputs['addVideoClip']>;
    adjust: ImageMutationProcedure<ImageInput, ImageOutputs['adjust']>;
    aiGenerativeExpand: ImageMutationProcedure<ImageInput, ImageOutputs['aiGenerativeExpand']>;
    aiGenerativeFill: ImageMutationProcedure<ImageInput, ImageOutputs['aiGenerativeFill']>;
    aiNeuralFilter: ImageMutationProcedure<ImageInput, ImageOutputs['aiNeuralFilter']>;
    aiProviderGenerate: ImageMutationProcedure<ImageInput, ImageOutputs['aiProviderGenerate']>;
    aiRemoveBackground: ImageMutationProcedure<ImageInput, ImageOutputs['aiRemoveBackground']>;
    aiSelect: ImageMutationProcedure<ImageInput, ImageOutputs['aiSelect']>;
    aiSelectVariation: ImageMutationProcedure<ImageInput, ImageOutputs['aiSelectVariation']>;
    aiSkyReplace: ImageMutationProcedure<ImageInput, ImageOutputs['aiSkyReplace']>;
    aiUpscale: ImageMutationProcedure<ImageInput, ImageOutputs['aiUpscale']>;
    applyComp: ImageMutationProcedure<ImageInput, ImageOutputs['applyComp']>;
    applyCubeLut: ImageMutationProcedure<ImageInput, ImageOutputs['applyCubeLut']>;
    applyDataSet: ImageMutationProcedure<ImageInput, ImageOutputs['applyDataSet']>;
    applyFilter: ImageMutationProcedure<ImageInput, ImageOutputs['applyFilter']>;
    applyFrame: ImageMutationProcedure<ImageInput, ImageOutputs['applyFrame']>;
    applyMask: ImageMutationProcedure<ImageInput, ImageOutputs['applyMask']>;
    assignProfile: ImageMutationProcedure<ImageInput, ImageOutputs['assignProfile']>;
    backgroundExport: ImageMutationProcedure<ImageInput, ImageOutputs['backgroundExport']>;
    batchProcess: ImageMutationProcedure<ImageInput, ImageOutputs['batchProcess']>;
    brushStroke: ImageMutationProcedure<ImageInput, ImageOutputs['brushStroke']>;
    cancelEngineJob: ImageMutationProcedure<ImageInput, ImageOutputs['cancelEngineJob']>;
    clearMeasurements: ImageMutationProcedure<ImageInput, ImageOutputs['clearMeasurements']>;
    contactSheet: ImageMutationProcedure<ImageInput, ImageOutputs['contactSheet']>;
    contentAwareFill: ImageMutationProcedure<ImageInput, ImageOutputs['contentAwareFill']>;
    convertMode: ImageMutationProcedure<ImageInput, ImageOutputs['convertMode']>;
    convertProfile: ImageMutationProcedure<ImageInput, ImageOutputs['convertProfile']>;
    convertToSmartObject: ImageMutationProcedure<ImageInput, ImageOutputs['convertToSmartObject']>;
    create: ImageMutationProcedure<ImageInput, ImageOutputs['create']>;
    createComp: ImageMutationProcedure<ImageInput, ImageOutputs['createComp']>;
    createCountGroup: ImageMutationProcedure<ImageInput, ImageOutputs['createCountGroup']>;
    createFrameAnimation: ImageMutationProcedure<ImageInput, ImageOutputs['createFrameAnimation']>;
    createShareLink: ImageMutationProcedure<ImageInput, ImageOutputs['createShareLink']>;
    createSnapshot: ImageMutationProcedure<ImageInput, ImageOutputs['createSnapshot']>;
    crop: ImageMutationProcedure<ImageInput, ImageOutputs['crop']>;
    defineVariable: ImageMutationProcedure<ImageInput, ImageOutputs['defineVariable']>;
    deleteCloudVersion: ImageMutationProcedure<ImageInput, ImageOutputs['deleteCloudVersion']>;
    deleteColorSampler: ImageMutationProcedure<ImageInput, ImageOutputs['deleteColorSampler']>;
    deleteComment: ImageMutationProcedure<ImageInput, ImageOutputs['deleteComment']>;
    deleteFrame: ImageMutationProcedure<ImageInput, ImageOutputs['deleteFrame']>;
    deleteLayer: ImageMutationProcedure<ImageInput, ImageOutputs['deleteLayer']>;
    deleteMask: ImageMutationProcedure<ImageInput, ImageOutputs['deleteMask']>;
    deletePath: ImageMutationProcedure<ImageInput, ImageOutputs['deletePath']>;
    deleteSmartFilter: ImageMutationProcedure<ImageInput, ImageOutputs['deleteSmartFilter']>;
    deleteSnapshot: ImageMutationProcedure<ImageInput, ImageOutputs['deleteSnapshot']>;
    deleteWorkspace: ImageMutationProcedure<ImageInput, ImageOutputs['deleteWorkspace']>;
    duplicateLayer: ImageMutationProcedure<ImageInput, ImageOutputs['duplicateLayer']>;
    exportActionSet: ImageMutationProcedure<ImageInput, ImageOutputs['exportActionSet']>;
    exportArtboards: ImageMutationProcedure<ImageInput, ImageOutputs['exportArtboards']>;
    exportAs: ImageMutationProcedure<ImageInput, ImageOutputs['exportAs']>;
    exportColourLookup: ImageMutationProcedure<ImageInput, ImageOutputs['exportColourLookup']>;
    exportDataSets: ImageMutationProcedure<ImageInput, ImageOutputs['exportDataSets']>;
    exportGif: ImageMutationProcedure<ImageInput, ImageOutputs['exportGif']>;
    exportImage: ImageMutationProcedure<ImageInput, ImageOutputs['exportImage']>;
    exportLayerComps: ImageMutationProcedure<ImageInput, ImageOutputs['exportLayerComps']>;
    exportLayersToFiles: ImageMutationProcedure<ImageInput, ImageOutputs['exportLayersToFiles']>;
    exportPaths: ImageMutationProcedure<ImageInput, ImageOutputs['exportPaths']>;
    exportPdf: ImageMutationProcedure<ImageInput, ImageOutputs['exportPdf']>;
    exportPdfX: ImageMutationProcedure<ImageInput, ImageOutputs['exportPdfX']>;
    exportPng: ImageMutationProcedure<ImageInput, ImageOutputs['exportPng']>;
    exportShortcutSet: ImageMutationProcedure<ImageInput, ImageOutputs['exportShortcutSet']>;
    exportVideo: ImageMutationProcedure<ImageInput, ImageOutputs['exportVideo']>;
    fill: ImageMutationProcedure<ImageInput, ImageOutputs['fill']>;
    flatten: ImageMutationProcedure<ImageInput, ImageOutputs['flatten']>;
    flattenFramesIntoLayers: ImageMutationProcedure<
      ImageInput,
      ImageOutputs['flattenFramesIntoLayers']
    >;
    flushOfflineQueue: ImageMutationProcedure<ImageInput, ImageOutputs['flushOfflineQueue']>;
    focusStack: ImageMutationProcedure<ImageInput, ImageOutputs['focusStack']>;
    gradient: ImageMutationProcedure<ImageInput, ImageOutputs['gradient']>;
    histogram: ImageMutationProcedure<ImageInput, ImageOutputs['histogram']>;
    historyBrush: ImageMutationProcedure<ImageInput, ImageOutputs['historyBrush']>;
    historyJump: ImageMutationProcedure<ImageInput, ImageOutputs['historyJump']>;
    importActionSet: ImageMutationProcedure<ImageInput, ImageOutputs['importActionSet']>;
    importDataSets: ImageMutationProcedure<ImageInput, ImageOutputs['importDataSets']>;
    importFormat: ImageMutationProcedure<ImageInput, ImageOutputs['importFormat']>;
    importImage: ImageMutationProcedure<ImageInput, ImageOutputs['importImage']>;
    importImageFromUrl: ImageMutationProcedure<ImageInput, ImageOutputs['importImageFromUrl']>;
    importPresetFile: ImageMutationProcedure<ImageInput, ImageOutputs['importPresetFile']>;
    invertMask: ImageMutationProcedure<ImageInput, ImageOutputs['invertMask']>;
    invertSelection: ImageMutationProcedure<ImageInput, ImageOutputs['invertSelection']>;
    inviteToEdit: ImageMutationProcedure<ImageInput, ImageOutputs['inviteToEdit']>;
    licenseStock: ImageMutationProcedure<ImageInput, ImageOutputs['licenseStock']>;
    loadIntoStack: ImageMutationProcedure<ImageInput, ImageOutputs['loadIntoStack']>;
    measureDistance: ImageMutationProcedure<ImageInput, ImageOutputs['measureDistance']>;
    mergeDown: ImageMutationProcedure<ImageInput, ImageOutputs['mergeDown']>;
    mergeHdr: ImageMutationProcedure<ImageInput, ImageOutputs['mergeHdr']>;
    moveLayer: ImageMutationProcedure<ImageInput, ImageOutputs['moveLayer']>;
    normalMapLayer: ImageMutationProcedure<ImageInput, ImageOutputs['normalMapLayer']>;
    openPsd: ImageMutationProcedure<ImageInput, ImageOutputs['openPsd']>;
    openSample: ImageMutationProcedure<ImageInput, ImageOutputs['openSample']>;
    optimizeAnimation: ImageMutationProcedure<ImageInput, ImageOutputs['optimizeAnimation']>;
    packageDocument: ImageMutationProcedure<ImageInput, ImageOutputs['packageDocument']>;
    pasteClipboardImage: ImageMutationProcedure<ImageInput, ImageOutputs['pasteClipboardImage']>;
    patch: ImageMutationProcedure<ImageInput, ImageOutputs['patch']>;
    pathToSelection: ImageMutationProcedure<ImageInput, ImageOutputs['pathToSelection']>;
    pdfPresentation: ImageMutationProcedure<ImageInput, ImageOutputs['pdfPresentation']>;
    photomerge: ImageMutationProcedure<ImageInput, ImageOutputs['photomerge']>;
    picturePackage: ImageMutationProcedure<ImageInput, ImageOutputs['picturePackage']>;
    placeImage: ImageMutationProcedure<ImageInput, ImageOutputs['placeImage']>;
    placeStock: ImageMutationProcedure<ImageInput, ImageOutputs['placeStock']>;
    playAction: ImageMutationProcedure<ImageInput, ImageOutputs['playAction']>;
    pluginLifecycle: ImageMutationProcedure<ImageInput, ImageOutputs['pluginLifecycle']>;
    presenceHeartbeat: ImageMutationProcedure<ImageInput, ImageOutputs['presenceHeartbeat']>;
    presetContentOp: ImageMutationProcedure<ImageInput, ImageOutputs['presetContentOp']>;
    presetManager: ImageMutationProcedure<ImageInput, ImageOutputs['presetManager']>;
    proofPreview: ImageMutationProcedure<ImageInput, ImageOutputs['proofPreview']>;
    purgeHistory: ImageMutationProcedure<ImageInput, ImageOutputs['purgeHistory']>;
    queueOfflineOperation: ImageMutationProcedure<
      ImageOutputs['queueOfflineOperation']
    quickExport: ImageMutationProcedure<ImageInput, ImageOutputs['quickExport']>;
    rasterizeLayer: ImageMutationProcedure<ImageInput, ImageOutputs['rasterizeLayer']>;
    rawDevelop: ImageMutationProcedure<ImageInput, ImageOutputs['rawDevelop']>;
    rawReset: ImageMutationProcedure<ImageInput, ImageOutputs['rawReset']>;
    rawSavePreset: ImageMutationProcedure<ImageInput, ImageOutputs['rawSavePreset']>;
    rawSnapshot: ImageMutationProcedure<ImageInput, ImageOutputs['rawSnapshot']>;
    recordJournal: ImageMutationProcedure<ImageInput, ImageOutputs['recordJournal']>;
    recordSelectionMeasurement: ImageMutationProcedure<
      ImageOutputs['recordSelectionMeasurement']
    recoverOpen: ImageMutationProcedure<ImageInput, ImageOutputs['recoverOpen']>;
    redeemShareLink: ImageMutationProcedure<ImageInput, ImageOutputs['redeemShareLink']>;
    redo: ImageMutationProcedure<ImageInput, ImageOutputs['redo']>;
    releaseEditLock: ImageMutationProcedure<ImageInput, ImageOutputs['releaseEditLock']>;
    removeClip: ImageMutationProcedure<ImageInput, ImageOutputs['removeClip']>;
    replacePlacedContents: ImageMutationProcedure<
      ImageOutputs['replacePlacedContents']
    replyComment: ImageMutationProcedure<ImageInput, ImageOutputs['replyComment']>;
    resetPreferences: ImageMutationProcedure<ImageInput, ImageOutputs['resetPreferences']>;
    resetToolOptions: ImageMutationProcedure<ImageInput, ImageOutputs['resetToolOptions']>;
    resetWorkspace: ImageMutationProcedure<ImageInput, ImageOutputs['resetWorkspace']>;
    resizeCanvas: ImageMutationProcedure<ImageInput, ImageOutputs['resizeCanvas']>;
    resizeImage: ImageMutationProcedure<ImageInput, ImageOutputs['resizeImage']>;
    resolveComment: ImageMutationProcedure<ImageInput, ImageOutputs['resolveComment']>;
    respondToInvite: ImageMutationProcedure<ImageInput, ImageOutputs['respondToInvite']>;
    restoreCloudVersion: ImageMutationProcedure<ImageInput, ImageOutputs['restoreCloudVersion']>;
    restoreSnapshot: ImageMutationProcedure<ImageInput, ImageOutputs['restoreSnapshot']>;
    retouchStroke: ImageMutationProcedure<ImageInput, ImageOutputs['retouchStroke']>;
    reverseFrames: ImageMutationProcedure<ImageInput, ImageOutputs['reverseFrames']>;
    revokeInvite: ImageMutationProcedure<ImageInput, ImageOutputs['revokeInvite']>;
    revokeShareLink: ImageMutationProcedure<ImageInput, ImageOutputs['revokeShareLink']>;
    rotate: ImageMutationProcedure<ImageInput, ImageOutputs['rotate']>;
    runGenerators: ImageMutationProcedure<ImageInput, ImageOutputs['runGenerators']>;
    runScript: ImageMutationProcedure<ImageInput, ImageOutputs['runScript']>;
    saveAccessibilityPrefs: ImageMutationProcedure<
      ImageOutputs['saveAccessibilityPrefs']
    saveAutomation: ImageMutationProcedure<ImageInput, ImageOutputs['saveAutomation']>;
    saveCloudVersion: ImageMutationProcedure<ImageInput, ImageOutputs['saveCloudVersion']>;
    saveForWeb: ImageMutationProcedure<ImageInput, ImageOutputs['saveForWeb']>;
    savePreferences: ImageMutationProcedure<ImageInput, ImageOutputs['savePreferences']>;
    savePsd: ImageMutationProcedure<ImageInput, ImageOutputs['savePsd']>;
    saveToolOptions: ImageMutationProcedure<ImageInput, ImageOutputs['saveToolOptions']>;
    saveWorkspace: ImageMutationProcedure<ImageInput, ImageOutputs['saveWorkspace']>;
    selectionToPath: ImageMutationProcedure<ImageInput, ImageOutputs['selectionToPath']>;
    setActiveWorkspace: ImageMutationProcedure<ImageInput, ImageOutputs['setActiveWorkspace']>;
    setAltText: ImageMutationProcedure<ImageInput, ImageOutputs['setAltText']>;
    setAudioTrack: ImageMutationProcedure<ImageInput, ImageOutputs['setAudioTrack']>;
    setFrameDelay: ImageMutationProcedure<ImageInput, ImageOutputs['setFrameDelay']>;
    setGeneratorsEnabled: ImageMutationProcedure<ImageInput, ImageOutputs['setGeneratorsEnabled']>;
    setHistoryOptions: ImageMutationProcedure<ImageInput, ImageOutputs['setHistoryOptions']>;
    setKeyframe: ImageMutationProcedure<ImageInput, ImageOutputs['setKeyframe']>;
    setLayerStyle: ImageMutationProcedure<ImageInput, ImageOutputs['setLayerStyle']>;
    setMeasurementScale: ImageMutationProcedure<ImageInput, ImageOutputs['setMeasurementScale']>;
    setOfflineMode: ImageMutationProcedure<ImageInput, ImageOutputs['setOfflineMode']>;
    setProof: ImageMutationProcedure<ImageInput, ImageOutputs['setProof']>;
    setSelection: ImageMutationProcedure<ImageInput, ImageOutputs['setSelection']>;
    setTimeline: ImageMutationProcedure<ImageInput, ImageOutputs['setTimeline']>;
    setWorkspaceFlags: ImageMutationProcedure<ImageInput, ImageOutputs['setWorkspaceFlags']>;
    shareLibrary: ImageMutationProcedure<ImageInput, ImageOutputs['shareLibrary']>;
    splitClipAt: ImageMutationProcedure<ImageInput, ImageOutputs['splitClipAt']>;
    stackStatistics: ImageMutationProcedure<ImageInput, ImageOutputs['stackStatistics']>;
    stampVisible: ImageMutationProcedure<ImageInput, ImageOutputs['stampVisible']>;
    strokePath: ImageMutationProcedure<ImageInput, ImageOutputs['strokePath']>;
    toggleWorkspacePanel: ImageMutationProcedure<ImageInput, ImageOutputs['toggleWorkspacePanel']>;
    transformLayer: ImageMutationProcedure<ImageInput, ImageOutputs['transformLayer']>;
    trim: ImageMutationProcedure<ImageInput, ImageOutputs['trim']>;
    tweenFrames: ImageMutationProcedure<ImageInput, ImageOutputs['tweenFrames']>;
    undo: ImageMutationProcedure<ImageInput, ImageOutputs['undo']>;
    updateLayer: ImageMutationProcedure<ImageInput, ImageOutputs['updateLayer']>;
    updateShape: ImageMutationProcedure<ImageInput, ImageOutputs['updateShape']>;
    updateSmartFilter: ImageMutationProcedure<ImageInput, ImageOutputs['updateSmartFilter']>;
    updateText: ImageMutationProcedure<ImageInput, ImageOutputs['updateText']>;
    videoFramesToLayers: ImageMutationProcedure<ImageInput, ImageOutputs['videoFramesToLayers']>;
    windowLevel: ImageMutationProcedure<ImageInput, ImageOutputs['windowLevel']>;
/** Imperative image client the panel calls for tile/export probes. */
export interface ImageClient {
    contrastCheck: ImageClientProcedure<ImageOutputs['contrastCheck']>;
    engineJobResult: ImageClientProcedure<ImageOutputs['engineJobResult']>;
    exportCubeLut: ImageClientProcedure<ImageOutputs['exportCubeLut']>;
    exportFormat: ImageClientProcedure<ImageOutputs['exportFormat']>;
    exportSwatches: ImageClientProcedure<ImageOutputs['exportSwatches']>;
    renderMip: ImageClientProcedure<ImageOutputs['renderMip']>;
    renderTile: ImageClientProcedure<ImageOutputs['renderTile']>;
 * session and the server image API above. Shell components
 * (ColorPicker, NumericInput, Tip, FormErrorSummary, PanelStates,
 * TeachEmptyState, ui button/progress, AnimatedIcon) and shell
 * functions (account mirror, caught-error, account locale, form
 * errors, toolbar, content keys, icon size token) live in
 * @dockflow/lib and are imported directly. Every member has a
 * signed-out / local-only default, so the panel degrades
 * before/without registration (core boots with the plugin absent).
  useSession: () => { data: ImageSession | null | undefined; isPending: boolean };
  useImageApi: () => ImageApi;
  useImageClient: () => ImageClient;
}
