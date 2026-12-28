import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  clipboardPlan,
  contrastGrade,
  contrastRatio,
  DIACRITICS_SAMPLE,
  decodeAco,
  decodeAse,
  describeDocument,
  describeLayer,
  detectFormat,
  dropPlan,
  encodeAco,
  encodeAse,
  FORMAT_REGISTRY,
  formatLocaleBytes,
  formatLocaleDate,
  formatLocaleNumber,
  generateCubeLut,
  HIGH_CONTRAST_PALETTE,
  hexToRgb,
  KEYBOARD_COMMANDS,
  layerAnnouncement,
  nextFocusRegion,
  parseCubeLut,
  psdFidelityReport,
  rtlPlan,
  serializeCubeLut,
  toolTooltip,
} from '../lib/image-access-formats';
import { adjustmentsSummary, searchAdjustmentsCases } from '../lib/image-adjustments';
import {
  angleDegrees,
  clampHistoryOptions,
  countGroupSummary,
  DEFAULT_HISTORY_OPTIONS,
  distancePx,
  measurementLogCsv,
  polygonAreaPx,
  polygonPerimeterPx,
  toLogical,
} from '../lib/image-analysis';
import {
  bindingsForEvent,
  exportActionSetFile,
  importActionSetFile,
  normalizeAutomationState,
  sampleActionSets,
  validatePluginManifest,
} from '../lib/image-automation';
import {
  acquireLock,
  activePresence,
  addComment,
  addShareLink,
  addVersionEntry,
  type CollaborationState,
  commentSummary,
  contentChecksum,
  documentFonts,
  effectiveRole,
  flushOfflineQueue,
  fontSyncStatus,
  inviteExpired,
  licenseStockAsset,
  lockStatus,
  queueOfflineOp,
  redeemableLink,
  releaseLock,
  replyToComment,
  responsiveStatus,
  rolePermissions,
  STOCK_ASSETS,
  searchStock,
  setCommentResolved,
  setInviteStatus,
  shareLibrary,
  stockWatermarkPlan,
  syncStatus,
  teamWorkspaceSummary,
  upsertInvite,
  upsertPresence,
} from '../lib/image-collaboration';
import { colourSummary, searchColourCases } from '../lib/image-colour';
import { detailSummary, PROOF_PRESETS, searchDetailCases } from '../lib/image-detail';
import { edgeSummary, searchEdgeCases } from '../lib/image-edge-states';
import {
  applyMenuCustomisation,
  blendModeForLetter,
  cycleBlendMode,
  cycleTool,
  shortcutConflicts as engineShortcutConflicts,
  menuSummary,
  numberKeyPercent,
  SHORTCUT_CATALOGUE,
  searchMenus,
  searchShortcuts,
  shortcutForPlatform,
  TOOL_GROUPS,
  validateShortcutSet,
} from '../lib/image-engine';
import { exportExtrasSummary, searchExportExtrasCases } from '../lib/image-export-extras';
import { searchFilters } from '../lib/image-filter-catalogue';
import { FILTERS_CASES } from '../lib/image-filters';
import {
  generatorSummary,
  normalizeGeneratorHook,
  searchGeneratorCases,
} from '../lib/image-generators';
import { historySummary, searchHistoryCases } from '../lib/image-history';
import {
  clipboardProfileDecision,
  ILLUSTRATOR_PASTE_OPTIONS,
  importSummary,
  scannerStatus,
  searchImportSources,
} from '../lib/image-import';
import { interactiveSummary, searchInteractiveCases } from '../lib/image-interactive';
import { LAYER_BLEND_MODES, layersSummary, searchLayersCases } from '../lib/image-layers';
import { metadataSummary, searchMetadataCases } from '../lib/image-metadata';
import {
  alignRects,
  brushDynamics,
  combineSelectionMask,
  cropRectForRatio,
  DIALOG_CATALOGUE,
  diffToolOptions,
  distributeRects,
  imageSizeEstimate,
  PRESET_TYPES,
  presetManagerOp,
  resetToolOptions,
  resolutionPlan,
  searchDialogs,
  searchToolOptions,
  sliceRect,
  smoothStrokePoints,
  straightenAngle,
  symmetryPoints,
  TOOL_OPTIONS_CATALOGUE,
  zoomScale,
} from '../lib/image-options';
import { paintingSummary, type SymmetryMode, searchPaintingCases } from '../lib/image-painting';
import { prepressSummary, searchPrepressCases } from '../lib/image-prepress';
import {
  BUILTIN_PRESET_SETS,
  exportPresetFile,
  importPresetFile,
  PRESET_CONTENT_TYPES,
  type PresetContentOp,
  type PresetContentType,
  presetApplyPlan,
  presetCatalogueSummary,
  presetContentOp,
  presetThumbnail,
  SAMPLE_IMAGES,
  searchPresets,
  TUTORIALS,
} from '../lib/image-presets';
import { retouchSummary, searchRetouchCases } from '../lib/image-retouch';
import {
  pluginLifecycle,
  SCRIPT_API_AREAS,
  scriptApiSummary,
  searchScriptApi,
} from '../lib/image-scripting';
import { searchSelectionCases, selectionSummary } from '../lib/image-selection';
import {
  adjacentKeyframeTime,
  cinemagraphPlan,
  clampTimeline,
  DEFAULT_TIMELINE,
  type ImageTimeline,
  onionSkinPlan,
  optimizeFrames,
  parseDataSetCsv,
  removeClip,
  splitClip,
  timelineDurationMs,
  timelineDurationSec,
  trimClip,
  tweenFrames,
  validateDataSets,
} from '../lib/image-timeline';
import {
  searchTools,
  toolInventorySummary,
  verifyTool,
  verifyToolInventory,
} from '../lib/image-tools';
import {
  searchTransformCases,
  transformSummary,
  WARP_PRESETS,
  type WarpPreset,
} from '../lib/image-transform';
import { searchTypeShapeCases, typeShapeSummary } from '../lib/image-typeshape';
import {
  activeWorkspace,
  allWorkspaces,
  BUILTIN_WORKSPACES,
  convertUnit,
  deleteCustomWorkspace,
  exportShortcutSet,
  HOME_TUTORIALS,
  homeRecent,
  IMAGE_MENUS,
  IMAGE_PANELS,
  importShortcutSet,
  normalizeMenuCustomisation,
  normalizePreferences,
  preferenceDiffs,
  resetPreferences,
  resetWorkspace,
  rulerTicks,
  saveCustomWorkspace,
  shortcutConflicts,
  simulateColourVision,
  toggleWorkspacePanel,
} from '../lib/image-workspace';
import { omitUndefined } from '../lib/omit-undefined';
import {
  adjustmentsPreview,
  adjustmentsProbe,
  adjustmentsReport,
  type PreviewAdjustment,
  verifyAdjustments,
} from './image-adjustments-verify';
import {
  AI_MODELS,
  aiGenerativeExpand,
  aiGenerativeFill,
  aiPngOf,
  aiRawOf,
  aiRemoveBackground,
  aiSelect,
  aiSkyReplace,
  aiUpscale,
  embedCredentials,
  extractCredentials,
  NEURAL_FILTERS,
  neuralFilterRaw,
  provenanceManifest,
  recordProvenance,
  verifyProvenance,
} from './image-ai';
import {
  historyBrushStroke,
  measureSelection,
  samplerReadouts,
  windowLevelLayer,
} from './image-analysis';
import {
  contactSheet,
  imageProcessor,
  pdfPresentation,
  picturePackage,
  playAction,
} from './image-automation';
import {
  deleteCollaborationState,
  deleteVersionSnapshot,
  ensureCollaborationState,
  generateShareToken,
  hashShareToken,
  listCollaborationStates,
  loadCollaborationState,
  loadVersionSnapshot,
  renderStockAsset,
  saveCollaborationState,
  saveVersionSnapshot,
} from './image-collaboration';
import {
  assignProfile,
  colorReadout,
  convertColorMode,
  convertToProfile,
  exportPdf,
  histogram,
  proofPreview,
  runAction,
  saveForWeb,
  separations,
} from './image-color';
import {
  colourProbe,
  colourReport,
  exportWithProfile,
  parseProfileFile,
  verifyColour,
} from './image-colour';
import {
  addLayerMask,
  adjustLayer,
  adjustmentLayer,
  applyBrushStroke,
  applyLayerMask,
  blankLayer,
  compositeRaw,
  convertToSmartObject,
  createDocument,
  cropDocument,
  duplicateLayer,
  exportImage,
  exportPng,
  fillLayer,
  fillLayerFromParams,
  gradientFill,
  type ImageDocument,
  importImage,
  invertLayerMask,
  mergeLayers,
  openPsd,
  rasterizeLayer,
  resizeCanvas,
  resizeImage,
  rotateDocument,
  sampleColor,
  savePsd,
  selectionMask,
  transformLayer,
  trimDocument,
} from './image-core';
import {
  detailProbe,
  detailProofPreview,
  detailReport,
  exportColourTable,
  importColourTable,
  parseSvgPasteReport,
  shapeExport,
  verifyDetail,
} from './image-detail';
import {
  conflictPlanForDocs,
  edgeProbe,
  healthReport,
  recoverOpen,
  verifyEdgeStates,
} from './image-edge-states';
import {
  cancelJob,
  dirtyTiles,
  documentChecksum,
  engineReport,
  jobResult,
  journalFor,
  listJobs,
  queueBackgroundExport,
  recordJournal,
  renderMip,
  renderTile,
} from './image-engine';
import { exportColourLookup, exportPaths, packageDocument } from './image-export-extras';
import { filterCatalogueSummary, verifyFilter, verifyFilters } from './image-filter-verification';
import {
  applyFilterToLayer,
  applyRetouchStroke,
  contentAwareFillLayer,
  type FilterId,
  patchLayer,
} from './image-filters';
import {
  filtersPreview,
  filtersReport,
  verifyFilters as verifyFiltersCases,
} from './image-filters-verify';
import {
  EXPORT_FORMATS,
  exportDocumentFormat,
  importDocumentFormat,
  loadAccessibilityPrefs,
  lutLayerPng,
  saveAccessibilityPrefs,
} from './image-formats';
import {
  documentGeneratorState,
  exportArtboards,
  exportAs,
  exportLayerComps,
  exportLayersToFiles,
  generatorPlan,
  loadGeneratorState,
  quickExport,
  runGenerators,
  saveGeneratorState,
} from './image-generators';
import { historyPreview, historyProbe, historyReport, verifyHistory } from './image-history-verify';
import {
  importFromUrl,
  importProbe,
  loadFilesIntoStack,
  pasteClipboard,
  placeIntoDocument,
  replacePlacedContents,
  verifyImportWorkflows,
  videoFramesToLayers,
} from './image-import';
import {
  interactiveProbe,
  interactiveReport,
  mixerStroke,
  verifyInteractive,
} from './image-interactive';
import { blendPreview, layersProbe, layersReport, verifyLayers } from './image-layers';
import {
  focusStackLayers,
  importRawImage,
  mergeHdrLayers,
  photomergeLayers,
  stackStatisticsLayers,
} from './image-merge';
import {
  exportWithMetadata,
  metadataProbe,
  metadataReport,
  parseMetadataFile,
  verifyMetadata,
} from './image-metadata';
import {
  loadPresetLibrary,
  loadToolOptions,
  savePresetLibrary,
  saveToolOptions,
} from './image-options';
import {
  paintingPreview,
  paintingProbe,
  paintingReport,
  verifyPainting,
} from './image-painting-verify';
import {
  exportPdfX,
  halftonePlate,
  prepressProbe,
  prepressReport,
  trapPreview,
  validatePdfBytes,
  verifyPrepress,
} from './image-prepress';
import { loadPresetContent, renderSamplePng, savePresetContent } from './image-presets';
import { developLayer, type RawMask, type RawSettings } from './image-raw';
import {
  BUILTIN_RAW_PRESETS,
  clippingStats,
  parseXmpSettings,
  settingsToXmp,
} from './image-raw-presets';
import {
  rawHistogram,
  rawPanelCatalogue,
  verifyRawPanel,
  verifyRawPanels,
} from './image-raw-verification';
import {
  type PreviewRetouchTool,
  retouchPreview,
  retouchProbe,
  retouchReport,
  verifyRetouch,
} from './image-retouch-verify';
import { runImageScript, runPlugin, scriptApiProbe, verifyScriptApi } from './image-scripting';
import {
  rangeReport,
  refineSelection,
  selectionProbe,
  selectionReport,
  verifySelection,
} from './image-selection';
import {
  applyDataSet,
  docAtFrame,
  exportAnimatedGif,
  exportTimelineVideo,
  extractVideoFrame,
  heightfieldObj,
  normalMapFromLayer,
  probeVideo,
  renderFramePng,
} from './image-timeline';
import { transformProbe, transformReport, verifyTransform, warpPreview } from './image-transform';
import {
  listFonts,
  listGlyphs,
  renderFrameLayer,
  renderPathLayer,
  renderShapeLayer,
  renderTextLayer,
  selectionToPath,
} from './image-type-shape';
import {
  typeShapePreview,
  typeShapeProbe,
  typeShapeReport,
  verifyTypeShape,
} from './image-typeshape-verify';
import { verificationCatalogue, verifyMatrices } from './image-verification';
import { loadWorkspaceState, performanceReadout, saveWorkspaceState } from './image-workspace';
import { protectedProcedure, t } from './procedure';

/** Image editor router. Every procedure auto-exposes as an MCP tool
 * (dockflow_image_*) via build-tool-registry introspection. */
const root = join(process.cwd(), 'data', 'image-docs');
const dirFor = (userId: string) => join(root, userId.replace(/[^\w-]/g, ''));
const fileFor = (userId: string, id: string) =>
  join(dirFor(userId), `${id.replace(/[^\w-]/g, '')}.json`);
async function readDocFile(ownerId: string, id: string): Promise<ImageDocument | null> {
  try {
    return JSON.parse(await readFile(fileFor(ownerId, id), 'utf8')) as ImageDocument;
  } catch {
    return null;
  }
}
/** Slice 13 access resolution: own documents first, then documents shared
 * with this account (accepted invite). The document always lives in the
 * owner's directory; collaborators read/write through it by role. */
async function resolveAccess(userId: string, id: string) {
  const own = await readDocFile(userId, id);
  if (own) return { ownerId: userId, role: 'owner' as const, doc: own, state: null };
  const state = await loadCollaborationState(id);
  const role = state ? effectiveRole(state, { id: userId }) : null;
  if (state && role) {
    const doc = await readDocFile(state.ownerId, id);
    if (doc) return { ownerId: state.ownerId, role, doc, state };
  }
  return null;
}
async function requireAccess(userId: string, id: string, edit = false) {
  const access = await resolveAccess(userId, id);
  if (!access) throw new TRPCError({ code: 'NOT_FOUND', message: 'Image document not found' });
  if (edit && !rolePermissions(access.role).edit) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Your role on this shared document does not allow editing',
    });
  }
  return access;
}
async function load(userId: string, id: string): Promise<ImageDocument> {
  const access = await resolveAccess(userId, id);
  if (!access) throw new TRPCError({ code: 'NOT_FOUND', message: 'Image document not found' });
  return access.doc;
}
async function store(userId: string, doc: ImageDocument): Promise<ImageDocument> {
  const state = await loadCollaborationState(doc.id);
  let ownerId = userId;
  if (state) {
    const role = effectiveRole(state, { id: userId });
    if (!rolePermissions(role).edit) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: 'Your role on this shared document does not allow editing',
      });
    }
    ownerId = state.ownerId;
  }
  doc.updatedAt = new Date().toISOString();
  await mkdir(dirFor(ownerId), { recursive: true });
  await writeFile(fileFor(ownerId, doc.id), JSON.stringify(doc));
  return doc;
}
const historyFileFor = (userId: string, id: string) =>
  join(dirFor(userId), `${id.replace(/[^\w-]/g, '')}.history.json`);
interface HistoryState {
  label: string;
  at: string;
  doc: ImageDocument;
}
interface History {
  undo: HistoryState[];
  redo: HistoryState[];
}
async function loadHistory(userId: string, id: string): Promise<History> {
  try {
    const raw = JSON.parse(await readFile(historyFileFor(userId, id), 'utf8')) as {
      undo: (HistoryState | ImageDocument)[];
      redo: (HistoryState | ImageDocument)[];
    };
    // Pre-slice-9 history files stored bare documents; normalise on read.
    const norm = (entries: (HistoryState | ImageDocument)[]): HistoryState[] =>
      entries.map((e) =>
        'doc' in e && e.doc
          ? (e as HistoryState)
          : { label: 'Edit', at: (e as ImageDocument).updatedAt, doc: e as ImageDocument },
      );
    return { undo: norm(raw.undo ?? []), redo: norm(raw.redo ?? []) };
  } catch {
    return { undo: [], redo: [] };
  }
}
async function storeHistory(userId: string, id: string, history: History) {
  await mkdir(dirFor(userId), { recursive: true });
  await writeFile(historyFileFor(userId, id), JSON.stringify(history));
}
const historyOptionsOf = (doc: ImageDocument) =>
  clampHistoryOptions(doc.historyOptions ?? DEFAULT_HISTORY_OPTIONS);
/** Every document mutation records the prior state as a labelled history
 * state (cap from history options), appends to the edit log, and creates
 * the opening snapshot on first edit when that option is on. Non-linear
 * history keeps the redo branch instead of clearing it. */
async function mutate(
  userId: string,
  id: string,
  fn: (doc: ImageDocument) => Promise<ImageDocument> | ImageDocument,
  label = 'Edit',
): Promise<ImageDocument> {
  const access = await resolveAccess(userId, id);
  if (!access) throw new TRPCError({ code: 'NOT_FOUND', message: 'Image document not found' });
  if (!rolePermissions(access.role).edit) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Your role on this shared document does not allow editing',
    });
  }
  const doc = access.doc;
  const options = historyOptionsOf(doc);
  const history = await loadHistory(access.ownerId, id);
  if (options.autoFirstSnapshot && !history.undo.length && !(doc.snapshots ?? []).length) {
    doc.snapshots = [
      {
        id: crypto.randomUUID(),
        name: 'Opening state',
        kind: 'full',
        createdAt: new Date().toISOString(),
        width: doc.width,
        height: doc.height,
        layers: structuredClone(doc.layers),
        selection: doc.selection ?? null,
      },
    ];
  }
  history.undo.push({ label, at: new Date().toISOString(), doc: structuredClone(doc) });
  history.undo = history.undo.slice(-options.states);
  if (!options.nonLinear) history.redo = [];
  const next = await fn(doc);
  next.editLog = [...(next.editLog ?? []), { at: new Date().toISOString(), action: label }].slice(
    -500,
  );
  await storeHistory(access.ownerId, id, history);
  return store(userId, next);
}
const layerOf = (doc: ImageDocument, layerId: string) => {
  const layer = doc.layers.find((l) => l.id === layerId);
  if (!layer) throw new TRPCError({ code: 'NOT_FOUND', message: 'Layer not found' });
  return layer;
};
const idInput = z.object({ id: z.string().max(64) });
const exportSettingsInput = z.object({
  format: z.enum(['png', 'jpeg', 'gif', 'svg']).optional(),
  scale: z.number().min(0.1).max(8).optional(),
  suffix: z.string().max(60).optional(),
  quality: z.number().int().min(1).max(100).optional(),
  transparency: z.boolean().optional(),
  matte: z.string().max(7).optional(),
  metadata: z.enum(['none', 'copyright', 'contact', 'all']).optional(),
  colourSpace: z.enum(['srgb', 'adobe-rgb', 'prophoto', 'display-p3']).optional(),
  embedProfile: z.boolean().optional(),
  trim: z.boolean().optional(),
  prefix: z.string().max(60).optional(),
});

const layerInput = z.object({ id: z.string(), layerId: z.string() });
const rgbInput = z.object({
  r: z.number().int().min(0).max(255),
  g: z.number().int().min(0).max(255),
  b: z.number().int().min(0).max(255),
});
const b64 = z.string().max(96 * 1024 * 1024);
const filterIdInput = z.enum([
  'average',
  'blur',
  'blur-more',
  'box-blur',
  'gaussian-blur',
  'motion-blur',
  'radial-blur',
  'surface-blur',
  'smart-blur',
  'sharpen',
  'sharpen-edges',
  'sharpen-more',
  'unsharp-mask',
  'smart-sharpen',
  'add-noise',
  'despeckle',
  'dust-scratches',
  'median',
  'reduce-noise',
  'mosaic',
  'crystallize',
  'facet',
  'fragment',
  'mezzotint',
  'pointillize',
  'pinch',
  'spherize',
  'twirl',
  'ripple',
  'wave',
  'zigzag',
  'polar-coordinates',
  'shear',
  'diffuse',
  'emboss',
  'find-edges',
  'solarize',
  'trace-contour',
  'wind',
  'clouds',
  'difference-clouds',
  'lens-flare',
  'custom',
  'high-pass',
  'maximum',
  'minimum',
  'offset',
  'lens-blur',
  'shape-blur',
  'field-blur',
  'iris-blur',
  'tilt-shift',
  'path-blur',
  'spin-blur',
  'displace',
  'glass',
  'ocean-ripple',
  'colour-halftone',
  'fibers',
  'flame',
  'lighting-effects',
  'picture-frame',
  'tree',
  'extrude',
  'oil-paint',
  'tiles',
  'hsb-hsl',
  'coloured-pencil',
  'cutout',
  'dry-brush',
  'film-grain',
  'fresco',
  'neon-glow',
  'paint-daubs',
  'palette-knife',
  'plastic-wrap',
  'poster-edges',
  'rough-pastels',
  'smudge-stick',
  'sponge',
  'underpainting',
  'watercolour',
  'accented-edges',
  'angled-strokes',
  'crosshatch',
  'dark-strokes',
  'ink-outlines',
  'spatter',
  'sprayed-strokes',
  'sumi-e',
  'bas-relief',
  'chalk-charcoal',
  'charcoal',
  'chrome',
  'conte-crayon',
  'graphic-pen',
  'halftone-pattern',
  'note-paper',
  'photocopy',
  'plaster',
  'reticulation',
  'stamp',
  'torn-edges',
  'water-paper',
  'craquelure',
  'grain',
  'mosaic-tiles',
  'patchwork',
  'stained-glass',
  'texturizer',
  'adaptive-wide-angle',
  'camera-raw-filter',
  'lens-correction',
  'liquify',
  'vanishing-point',
]);
const filterParamsInput = z
  .object({
    radius: z.number().min(0).max(500).optional(),
    amount: z.number().min(-10).max(10).optional(),
    angle: z.number().min(-720).max(720).optional(),
    distance: z.number().min(0).max(2000).optional(),
    threshold: z.number().min(0).max(255).optional(),
    seed: z.number().int().optional(),
    monochromatic: z.boolean().optional(),
    cellSize: z.number().min(1).max(500).optional(),
    centerX: z.number().min(0).max(1).optional(),
    centerY: z.number().min(0).max(1).optional(),
    offsetX: z.number().min(-16384).max(16384).optional(),
    offsetY: z.number().min(-16384).max(16384).optional(),
    wrap: z.enum(['wrap', 'repeat', 'transparent']).optional(),
    kernel: z.array(z.number()).length(25).optional(),
    kernelScale: z.number().optional(),
    kernelOffset: z.number().optional(),
  })
  .default({});

const textParamsInput = z.object({
  text: z.string().max(20000),
  x: z.number().min(-16384).max(16384),
  y: z.number().min(-16384).max(16384),
  boxWidth: z.number().min(0).max(16384).optional(),
  boxHeight: z.number().min(0).max(16384).optional(),
  fontFamily: z.string().min(1).max(100),
  fontSize: z.number().min(1).max(2000),
  color: rgbInput,
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  align: z.enum(['left', 'center', 'right', 'justify']).optional(),
  lineHeight: z.number().min(0).max(10).optional(),
  letterSpacing: z.number().min(-100).max(500).optional(),
  underline: z.boolean().optional(),
  strikethrough: z.boolean().optional(),
  caps: z.enum(['none', 'all', 'small', 'title']).optional(),
  vertical: z.boolean().optional(),
  warp: z
    .object({
      style: z.enum([
        'none',
        'arc',
        'arch',
        'bulge',
        'flag',
        'wave',
        'fish',
        'rise',
        'squeeze',
        'twist',
      ]),
      bend: z.number().min(-100).max(100),
    })
    .optional(),
  features: z.array(z.string().max(4)).max(32).optional(),
});
const pathPointInput = z.object({
  x: z.number().min(-16384).max(32768),
  y: z.number().min(-16384).max(32768),
  inX: z.number().optional(),
  inY: z.number().optional(),
  outX: z.number().optional(),
  outY: z.number().optional(),
});
const pathInput = z.object({
  points: z.array(pathPointInput).min(2).max(5000),
  closed: z.boolean(),
});
const shapeParamsInput = z.object({
  shape: z.enum(['rect', 'rounded-rect', 'ellipse', 'polygon', 'star', 'line', 'custom-path']),
  x: z.number().min(-16384).max(16384),
  y: z.number().min(-16384).max(16384),
  width: z.number().min(0).max(32768),
  height: z.number().min(0).max(32768),
  radius: z.number().min(0).max(8192).optional(),
  sides: z.number().int().min(3).max(64).optional(),
  points: z.number().int().min(3).max(64).optional(),
  innerRadius: z.number().min(0.05).max(0.95).optional(),
  path: z.array(pathPointInput).max(5000).optional(),
  closed: z.boolean().optional(),
  fill: z
    .object({
      type: z.enum(['solid', 'gradient', 'none']),
      color: rgbInput,
      colorB: rgbInput.optional(),
      angle: z.number().optional(),
    })
    .optional(),
  stroke: z
    .object({
      color: rgbInput,
      width: z.number().min(0).max(500),
      dash: z.array(z.number().min(0).max(500)).max(16).optional(),
      align: z.enum(['inside', 'center', 'outside']).optional(),
    })
    .optional(),
  rotation: z.number().min(-360).max(360).optional(),
});
const frameParamsInput = z.object({
  shape: z.enum(['rect', 'ellipse', 'rounded-rect']),
  x: z.number().min(-16384).max(16384),
  y: z.number().min(-16384).max(16384),
  width: z.number().min(1).max(32768),
  height: z.number().min(1).max(32768),
  radius: z.number().min(0).max(8192).optional(),
  imagePngBase64: b64.optional(),
  fit: z.enum(['cover', 'contain', 'fill']).optional(),
  offsetX: z.number().min(-16384).max(16384).optional(),
  offsetY: z.number().min(-16384).max(16384).optional(),
  scale: z.number().min(0.01).max(20).optional(),
});

const rawNum = z.number().min(-1000).max(1000).optional();
const curvePointsInput = z
  .array(z.object({ x: z.number().min(0).max(255), y: z.number().min(0).max(255) }))
  .max(32)
  .optional();
const gradeWheelInput = z.object({ hue: rawNum, saturation: rawNum, luminance: rawNum }).optional();
const mixerRangeInput = z.object({ hue: rawNum, saturation: rawNum, luminance: rawNum }).optional();
const rawSettingsInput = z.object({
  profile: z.enum(['color', 'monochrome', 'landscape', 'portrait', 'vivid', 'flat']).optional(),
  profileAmount: rawNum,
  whiteBalance: z
    .enum([
      'as-shot',
      'auto',
      'daylight',
      'cloudy',
      'shade',
      'tungsten',
      'fluorescent',
      'flash',
      'custom',
    ])
    .optional(),
  temperature: z.number().min(2000).max(50000).optional(),
  tint: rawNum,
  exposure: z.number().min(-5).max(5).optional(),
  contrast: rawNum,
  highlights: rawNum,
  shadows: rawNum,
  whites: rawNum,
  blacks: rawNum,
  texture: rawNum,
  clarity: rawNum,
  dehaze: rawNum,
  vibrance: rawNum,
  saturation: rawNum,
  curveShadows: rawNum,
  curveDarks: rawNum,
  curveLights: rawNum,
  curveHighlights: rawNum,
  curvePoints: curvePointsInput,
  curveRed: curvePointsInput,
  curveGreen: curvePointsInput,
  curveBlue: curvePointsInput,
  colorMixer: z
    .object({
      red: mixerRangeInput,
      orange: mixerRangeInput,
      yellow: mixerRangeInput,
      green: mixerRangeInput,
      aqua: mixerRangeInput,
      blue: mixerRangeInput,
      purple: mixerRangeInput,
      magenta: mixerRangeInput,
    })
    .optional(),
  grading: z
    .object({
      shadows: gradeWheelInput,
      midtones: gradeWheelInput,
      highlights: gradeWheelInput,
      global: gradeWheelInput,
      blending: rawNum,
      balance: rawNum,
    })
    .optional(),
  detail: z
    .object({
      sharpenAmount: rawNum,
      sharpenRadius: rawNum,
      sharpenDetail: rawNum,
      sharpenMasking: rawNum,
      noiseLuminance: rawNum,
      noiseColor: rawNum,
      noiseDetail: rawNum,
      noiseContrast: rawNum,
      noiseSmoothness: rawNum,
      aiDenoise: rawNum,
      rawEnhance: z.boolean().optional(),
    })
    .optional(),
  optics: z
    .object({
      chromaticAberration: z.boolean().optional(),
      caRedCyan: rawNum,
      caBlueYellow: rawNum,
      defringePurpleAmount: rawNum,
      defringePurpleHue: z.tuple([z.number(), z.number()]).optional(),
      defringeGreenAmount: rawNum,
      defringeGreenHue: z.tuple([z.number(), z.number()]).optional(),
      lensDistortion: rawNum,
      vignetteCorrection: rawNum,
      enableLensProfile: z.boolean().optional(),
      lensProfile: z.string().max(64).optional(),
    })
    .optional(),
  geometry: z
    .object({
      upright: z.enum(['off', 'auto', 'level', 'vertical', 'full', 'guided']).optional(),
      distortion: rawNum,
      vertical: rawNum,
      horizontal: rawNum,
      rotate: rawNum,
      scale: rawNum,
      aspect: rawNum,
      xOffset: rawNum,
      yOffset: rawNum,
      constrainCrop: z.boolean().optional(),
      guidedLines: z
        .array(z.object({ x0: z.number(), y0: z.number(), x1: z.number(), y1: z.number() }))
        .max(16)
        .optional(),
    })
    .optional(),
  effects: z
    .object({
      grainAmount: rawNum,
      grainSize: rawNum,
      grainRoughness: rawNum,
      vignetteAmount: rawNum,
      vignetteMidpoint: rawNum,
      vignetteRoundness: rawNum,
      vignetteFeather: rawNum,
      vignetteHighlights: rawNum,
    })
    .optional(),
  calibration: z
    .object({
      processVersion: rawNum,
      shadowTint: rawNum,
      redPrimaryHue: rawNum,
      redPrimarySaturation: rawNum,
      greenPrimaryHue: rawNum,
      greenPrimarySaturation: rawNum,
      bluePrimaryHue: rawNum,
      bluePrimarySaturation: rawNum,
    })
    .optional(),
  pointColor: z
    .object({
      hue: rawNum,
      range: rawNum,
      hueShift: rawNum,
      saturationShift: rawNum,
      luminanceShift: rawNum,
    })
    .optional(),
  healSpots: z
    .array(
      z.object({
        x: z.number(),
        y: z.number(),
        radius: z.number().min(1).max(4000),
        mode: z.enum(['remove', 'heal', 'clone']).optional(),
        opacity: z.number().min(0).max(1).optional(),
        sourceX: z.number().optional(),
        sourceY: z.number().optional(),
      }),
    )
    .max(256)
    .optional(),
  redEyeSpots: z
    .array(z.object({ x: z.number(), y: z.number(), radius: z.number().min(1).max(1000) }))
    .max(64)
    .optional(),
  crop: z
    .object({
      x: z.number().min(0).max(1).optional(),
      y: z.number().min(0).max(1).optional(),
      width: z.number().min(0.01).max(1).optional(),
      height: z.number().min(0.01).max(1).optional(),
      straighten: z.number().min(-45).max(45).optional(),
      flipHorizontal: z.boolean().optional(),
      flipVertical: z.boolean().optional(),
    })
    .optional(),
  seed: z.number().int().optional(),
});
const rawMaskInput = z.object({
  id: z.string().max(64).optional(),
  name: z.string().max(100).optional(),
  kind: z.enum([
    'linear',
    'radial',
    'brush',
    'color-range',
    'luminance-range',
    'subject',
    'sky',
    'background',
    'people',
    'objects',
    'depth-range',
  ]),
  mode: z.enum(['add', 'subtract', 'intersect']).optional(),
  invert: z.boolean().optional(),
  feather: rawNum,
  x0: rawNum,
  y0: rawNum,
  x1: rawNum,
  y1: rawNum,
  radiusX: rawNum,
  radiusY: rawNum,
  rotation: rawNum,
  strokes: z
    .array(
      z.object({
        points: z.array(z.object({ x: z.number(), y: z.number() })).max(2000),
        radius: z.number().min(1).max(2000),
        flow: z.number().min(0).max(1).optional(),
      }),
    )
    .max(64)
    .optional(),
  color: rgbInput.optional(),
  range: rawNum,
  luminance: rawNum,
  settings: rawSettingsInput,
});

/** Slice 13 helpers: collaboration state with token hashes stripped for
 * clients, and access+state resolution (owner's first visit registers the
 * cloud document record). */
const publicCollaborationState = (state: CollaborationState) => ({
  ...state,
  links: state.links.map(({ tokenHash: _tokenHash, ...link }) => link),
});
async function collabFor(
  user: { id: string; email?: string | null | undefined },
  id: string,
  edit = false,
) {
  const access = await requireAccess(user.id, id, edit);
  let state = await loadCollaborationState(id);
  if (!state) {
    if (access.role !== 'owner') {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Collaboration record not found' });
    }
    state = await saveCollaborationState(
      await ensureCollaborationState(id, user.id, user.email ?? null),
    );
  }
  return { access, state };
}
const requireSharePermission = (role: string) => {
  if (!rolePermissions(role as never).share) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the owner can share this document' });
  }
};

export const imageRouter = t.router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.session.user.id;
    let own: ImageDocument[] = [];
    try {
      const files = await readdir(dirFor(userId));
      own = await Promise.all(
        files
          .filter((f) => f.endsWith('.json') && !f.endsWith('.history.json') && !f.startsWith('_'))
          .map(
            async (f) =>
              JSON.parse(await readFile(join(dirFor(userId), f), 'utf8')) as ImageDocument,
          ),
      );
    } catch {
      own = [];
    }
    // Slice 13: documents shared with this account ride the same list.
    const shared: { doc: ImageDocument; ownerId: string; role: string }[] = [];
    for (const state of await listCollaborationStates()) {
      if (state.ownerId === userId) continue;
      const role = effectiveRole(state, { id: userId, email: ctx.session.user.email });
      if (!role) continue;
      const doc = await readDocFile(state.ownerId, state.documentId);
      if (doc) shared.push({ doc, ownerId: state.ownerId, role });
    }
    const ownIds = new Set(own.map((d) => d.id));
    return [
      ...own.map((doc) => ({ doc, ownerId: userId, role: 'owner' })),
      ...shared.filter((s) => !ownIds.has(s.doc.id)),
    ]
      .map(({ doc: { layers: _layers, ...rest }, ownerId, role }) => ({
        ...rest,
        layerCount: _layers.length,
        ownerId,
        sharedRole: role,
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }),
  get: protectedProcedure
    .input(idInput)
    .query(({ ctx, input }) => load(ctx.session.user.id, input.id)),
  create: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(200),
        width: z.number().int().min(1).max(16384),
        height: z.number().int().min(1).max(16384),
        background: z.enum(['white', 'black', 'transparent', 'color']).optional(),
        backgroundColor: rgbInput.optional(),
        resolution: z.number().min(1).max(2400).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      store(
        ctx.session.user.id,
        await createDocument(input.name, input.width, input.height, omitUndefined(input)),
      ),
    ),
  delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const access = await requireAccess(ctx.session.user.id, input.id);
    if (access.role !== 'owner') {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: 'Only the owner can delete this document',
      });
    }
    await rm(fileFor(access.ownerId, input.id), { force: true });
    await rm(historyFileFor(access.ownerId, input.id), { force: true });
    await deleteCollaborationState(input.id);
    return { ok: true };
  }),
  openPsd: protectedProcedure
    .input(z.object({ name: z.string().max(200), dataBase64: b64 }))
    .mutation(async ({ ctx, input }) =>
      store(
        ctx.session.user.id,
        await openPsd(input.name, Buffer.from(input.dataBase64, 'base64')),
      ),
    ),
  importImage: protectedProcedure
    .input(z.object({ name: z.string().max(200), dataBase64: b64 }))
    .mutation(async ({ ctx, input }) =>
      store(
        ctx.session.user.id,
        await importImage(input.name, Buffer.from(input.dataBase64, 'base64')),
      ),
    ),
  savePsd: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    let doc = await load(ctx.session.user.id, input.id);
    if (historyOptionsOf(doc).snapshotOnSave) {
      doc = await mutate(
        ctx.session.user.id,
        input.id,
        (d) => {
          d.snapshots = [
            ...(d.snapshots ?? []),
            {
              id: crypto.randomUUID(),
              name: `Saved ${new Date().toISOString()}`,
              kind: 'full' as const,
              createdAt: new Date().toISOString(),
              width: d.width,
              height: d.height,
              layers: structuredClone(d.layers),
              selection: d.selection ?? null,
            },
          ].slice(-50);
          return d;
        },
        'Snapshot on save',
      );
    }
    return {
      name: `${doc.name.replace(/\.psd$/i, '')}.psd`,
      dataBase64: (await savePsd(doc)).toString('base64'),
    };
  }),
  exportPng: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return {
      name: `${doc.name.replace(/\.(psd|png)$/i, '')}.png`,
      dataBase64: (await exportPng(doc)).toString('base64'),
    };
  }),
  addLayer: protectedProcedure
    .input(z.object({ id: z.string(), name: z.string().max(200).optional() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        doc.layers.push(await blankLayer(doc, input.name ?? `Layer ${doc.layers.length}`));
        return doc;
      }),
    ),
  updateLayer: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerId: z.string(),
        name: z.string().max(200).optional(),
        visible: z.boolean().optional(),
        opacity: z.number().min(0).max(1).optional(),
        blendMode: z
          .enum([
            'normal',
            'dissolve',
            'darken',
            'multiply',
            'color-burn',
            'linear-burn',
            'darker-color',
            'lighten',
            'screen',
            'color-dodge',
            'linear-dodge',
            'lighter-color',
            'overlay',
            'soft-light',
            'hard-light',
            'vivid-light',
            'linear-light',
            'pin-light',
            'hard-mix',
            'difference',
            'exclusion',
            'subtract',
            'divide',
            'hue',
            'saturation',
            'color',
            'luminosity',
          ])
          .optional(),
        maskEnabled: z.boolean().optional(),
        clipped: z.boolean().optional(),
        fillOpacity: z.number().min(0).max(1).optional(),
        locked: z.boolean().optional(),
        colorLabel: z.string().max(32).nullable().optional(),
        groupId: z.string().max(64).nullable().optional(),
        groupName: z.string().max(200).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        Object.assign(
          layerOf(doc, input.layerId),
          Object.fromEntries(
            Object.entries(input).filter(
              ([k, v]) => !['id', 'layerId'].includes(k) && v !== undefined,
            ),
          ),
        );
        return doc;
      }),
    ),
  deleteLayer: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, (doc) => {
      doc.layers = doc.layers.filter((l) => l.id !== input.layerId);
      return doc;
    }),
  ),
  duplicateLayer: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, (doc) => {
      const i = doc.layers.findIndex((l) => l.id === input.layerId);
      doc.layers.splice(i + 1, 0, duplicateLayer(layerOf(doc, input.layerId)));
      return doc;
    }),
  ),
  moveLayer: protectedProcedure
    .input(z.object({ id: z.string(), layerId: z.string(), direction: z.enum(['up', 'down']) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        const j = input.direction === 'up' ? i + 1 : i - 1;
        if (i >= 0 && j >= 0 && j < doc.layers.length)
          [doc.layers[i], doc.layers[j]] = [doc.layers[j]!, doc.layers[i]!];
        return doc;
      }),
    ),
  mergeDown: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, async (doc) => {
      const i = doc.layers.findIndex((l) => l.id === input.layerId);
      if (i <= 0) return doc;
      const merged = await mergeLayers(
        doc,
        [doc.layers[i - 1]!, doc.layers[i]!],
        doc.layers[i]!.name,
      );
      doc.layers.splice(i - 1, 2, merged);
      return doc;
    }),
  ),
  flatten: protectedProcedure.input(idInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, async (doc) => {
      doc.layers = [await mergeLayers(doc, doc.layers, 'Background')];
      return doc;
    }),
  ),
  brushStroke: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerId: z.string(),
        points: z
          .array(z.object({ x: z.number(), y: z.number() }))
          .min(1)
          .max(10000),
        size: z.number().min(1).max(1000),
        hardness: z.number().min(0).max(1),
        color: rgbInput,
        opacity: z.number().min(0).max(1),
        erase: z.boolean().optional(),
        target: z.enum(['layer', 'mask']).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        if (i < 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Layer not found' });
        doc.layers[i] = await applyBrushStroke(doc.layers[i]!, doc, omitUndefined(input));
        return doc;
      }),
    ),
  fill: protectedProcedure
    .input(layerInput.extend({ color: rgbInput, opacity: z.number().min(0).max(1) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        doc.layers[i] = await fillLayer(
          layerOf(doc, input.layerId),
          doc,
          input.color,
          input.opacity,
        );
        return doc;
      }),
    ),
  gradient: protectedProcedure
    .input(
      layerInput.extend({
        from: z.object({ x: z.number(), y: z.number() }),
        to: z.object({ x: z.number(), y: z.number() }),
        colorA: rgbInput,
        colorB: rgbInput,
        style: z.enum(['linear', 'radial']),
        opacity: z.number().min(0).max(1),
        reverse: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        doc.layers[i] = await gradientFill(layerOf(doc, input.layerId), doc, omitUndefined(input));
        return doc;
      }),
    ),
  sampleColor: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        x: z.number(),
        y: z.number(),
        size: z.number().int().min(1).max(101).optional(),
        layerId: z.string().optional(),
      }),
    )
    .query(async ({ ctx, input }) =>
      sampleColor(
        await load(ctx.session.user.id, input.id),
        input.x,
        input.y,
        input.size ?? 1,
        input.layerId,
      ),
    ),
  setSelection: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        selection: z
          .object({
            kind: z.enum(['rect', 'ellipse', 'polygon']),
            x: z.number(),
            y: z.number(),
            width: z.number().min(0),
            height: z.number().min(0),
            points: z
              .array(z.object({ x: z.number(), y: z.number() }))
              .max(10000)
              .optional(),
            inverted: z.boolean().optional(),
            feather: z.number().min(0).max(250).optional(),
          })
          .nullable(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      doc.selection = input.selection;
      return store(ctx.session.user.id, doc);
    }),
  invertSelection: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    if (doc.selection) doc.selection.inverted = !doc.selection.inverted;
    return store(ctx.session.user.id, doc);
  }),
  addMask: protectedProcedure
    .input(layerInput.extend({ mode: z.enum(['reveal', 'hide', 'selection']) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        doc.layers[i] = await addLayerMask(layerOf(doc, input.layerId), doc, input.mode);
        return doc;
      }),
    ),
  applyMask: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, async (doc) => {
      const i = doc.layers.findIndex((l) => l.id === input.layerId);
      doc.layers[i] = await applyLayerMask(layerOf(doc, input.layerId));
      return doc;
    }),
  ),
  deleteMask: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, (doc) => {
      layerOf(doc, input.layerId).maskPngBase64 = null;
      return doc;
    }),
  ),
  invertMask: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, async (doc) => {
      const i = doc.layers.findIndex((l) => l.id === input.layerId);
      doc.layers[i] = await invertLayerMask(layerOf(doc, input.layerId));
      return doc;
    }),
  ),
  crop: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        x: z.number(),
        y: z.number(),
        width: z.number().min(1),
        height: z.number().min(1),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) =>
        cropDocument(doc, input.x, input.y, input.width, input.height),
      ),
    ),
  resizeImage: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        width: z.number().int().min(1).max(16384),
        height: z.number().int().min(1).max(16384),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => resizeImage(doc, input.width, input.height)),
    ),
  resizeCanvas: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        width: z.number().int().min(1).max(16384),
        height: z.number().int().min(1).max(16384),
        anchor: z.enum(['nw', 'n', 'ne', 'w', 'center', 'e', 'sw', 's', 'se']).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) =>
        resizeCanvas(doc, input.width, input.height, input.anchor),
      ),
    ),
  rotate: protectedProcedure
    .input(z.object({ id: z.string(), op: z.enum(['cw', 'ccw', '180', 'flipH', 'flipV']) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => rotateDocument(doc, input.op)),
    ),
  trim: protectedProcedure
    .input(idInput)
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => trimDocument(doc)),
    ),
  adjust: protectedProcedure
    .input(
      layerInput.extend({
        brightness: z.number().min(-1).max(1).optional(),
        contrast: z.number().min(-1).max(1).optional(),
        saturation: z.number().min(-1).max(2).optional(),
        hue: z.number().min(-180).max(180).optional(),
        invert: z.boolean().optional(),
        grayscale: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        doc.layers[i] = await adjustLayer(layerOf(doc, input.layerId), doc, omitUndefined(input));
        return doc;
      }),
    ),
  exportImage: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        format: z.enum(['png', 'jpeg', 'webp', 'tiff', 'gif', 'avif']),
        quality: z.number().int().min(1).max(100).optional(),
        scale: z.number().min(0.05).max(8).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const ext = input.format === 'jpeg' ? 'jpg' : input.format;
      return {
        name: `${doc.name.replace(/\.[^.]+$/, '')}.${ext}`,
        dataBase64: (await exportImage(doc, input.format, input.quality, input.scale)).toString(
          'base64',
        ),
      };
    }),

  composite: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return { dataBase64: (await exportPng(doc)).toString('base64') };
  }),
  addAdjustmentLayer: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        type: z.enum([
          'brightness-contrast',
          'levels',
          'curves',
          'exposure',
          'vibrance',
          'hue-saturation',
          'color-balance',
          'black-white',
          'photo-filter',
          'channel-mixer',
          'invert',
          'posterize',
          'threshold',
          'gradient-map',
          'color-lookup',
          'selective-color',
          'shadows-highlights',
          'hdr-toning',
          'desaturate',
          'match-color',
          'replace-color',
          'equalize',
          'variations',
        ]),
        params: z.record(z.string(), z.unknown()).default({}),
        clipped: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = await adjustmentLayer(doc, input.type, input.params as never);
        layer.clipped = input.clipped;
        doc.layers.push(layer);
        return doc;
      }),
    ),
  updateAdjustment: protectedProcedure
    .input(layerInput.extend({ params: z.record(z.string(), z.unknown()) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const layer = layerOf(doc, input.layerId);
        if (layer.adjustment) layer.adjustment.params = input.params as never;
        return doc;
      }),
    ),
  addFillLayer: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        fill: z.object({
          type: z.enum(['solid', 'gradient']),
          color: rgbInput,
          colorB: rgbInput.optional(),
          angle: z.number().optional(),
          style: z.enum(['linear', 'radial']).optional(),
          reverse: z.boolean().optional(),
        }),
        clipped: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = await fillLayerFromParams(doc, omitUndefined(input.fill));
        layer.clipped = input.clipped;
        doc.layers.push(layer);
        return doc;
      }),
    ),
  updateFill: protectedProcedure
    .input(
      layerInput.extend({
        fill: z.object({
          type: z.enum(['solid', 'gradient']),
          color: rgbInput,
          colorB: rgbInput.optional(),
          angle: z.number().optional(),
          style: z.enum(['linear', 'radial']).optional(),
          reverse: z.boolean().optional(),
        }),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        layerOf(doc, input.layerId).fill = input.fill;
        return doc;
      }),
    ),
  setLayerStyle: protectedProcedure
    .input(layerInput.extend({ styles: z.record(z.string(), z.unknown()).nullable() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        layerOf(doc, input.layerId).styles = (input.styles ?? undefined) as never;
        return doc;
      }),
    ),
  transformLayer: protectedProcedure
    .input(
      layerInput.extend({
        dx: z.number().optional(),
        dy: z.number().optional(),
        scaleX: z.number().min(0.01).max(20).optional(),
        scaleY: z.number().min(0.01).max(20).optional(),
        rotate: z.number().optional(),
        flipH: z.boolean().optional(),
        flipV: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        doc.layers[i] = await transformLayer(
          layerOf(doc, input.layerId),
          doc,
          omitUndefined(input),
        );
        return doc;
      }),
    ),
  convertToSmartObject: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, (doc) => {
      const i = doc.layers.findIndex((l) => l.id === input.layerId);
      doc.layers[i] = convertToSmartObject(layerOf(doc, input.layerId));
      return doc;
    }),
  ),
  rasterizeLayer: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, async (doc) => {
      const i = doc.layers.findIndex((l) => l.id === input.layerId);
      const layer = layerOf(doc, input.layerId);
      if (layer.kind === 'adjustment' || layer.kind === 'fill' || layer.styles) {
        const baked = await mergeLayers(doc, [layer], layer.name);
        doc.layers[i] = { ...baked, id: layer.id };
      } else doc.layers[i] = rasterizeLayer(layer);
      return doc;
    }),
  ),
  stampVisible: protectedProcedure.input(idInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, async (doc) => {
      doc.layers.push(await mergeLayers(doc, doc.layers, 'Stamp Visible'));
      return doc;
    }),
  ),
  createComp: protectedProcedure
    .input(z.object({ id: z.string(), name: z.string().min(1).max(200) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        doc.comps = [
          ...(doc.comps ?? []),
          {
            id: crypto.randomUUID(),
            name: input.name,
            state: Object.fromEntries(
              doc.layers.map((l) => [l.id, { visible: l.visible, opacity: l.opacity }]),
            ),
          },
        ];
        return doc;
      }),
    ),
  applyComp: protectedProcedure
    .input(z.object({ id: z.string(), compId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const comp = doc.comps?.find((c) => c.id === input.compId);
        if (comp)
          for (const layer of doc.layers) {
            const state = comp.state[layer.id];
            if (state) Object.assign(layer, state);
          }
        return doc;
      }),
    ),
  deleteComp: protectedProcedure
    .input(z.object({ id: z.string(), compId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        doc.comps = (doc.comps ?? []).filter((c) => c.id !== input.compId);
        return doc;
      }),
    ),
  applyFilter: protectedProcedure
    .input(
      layerInput.extend({
        filter: filterIdInput,
        params: filterParamsInput,
        /** Non-destructive: append to the smart-filter stack (converts to smart). */
        asSmartFilter: z.boolean().optional(),
        opacity: z.number().min(0).max(1).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        const layer = layerOf(doc, input.layerId);
        if (input.asSmartFilter) {
          const smart = layer.kind === 'smart' ? layer : convertToSmartObject(layer);
          smart.smartFilters = [
            ...(smart.smartFilters ?? []),
            {
              id: crypto.randomUUID(),
              filter: input.filter as FilterId,
              params: omitUndefined(input.params),
              enabled: true,
              opacity: input.opacity ?? 1,
            },
          ];
          doc.layers[i] = smart;
        } else {
          doc.layers[i] = await applyFilterToLayer(
            layer,
            input.filter as FilterId,
            omitUndefined(input.params),
            selectionMask(doc),
          );
        }
        return doc;
      }),
    ),
  updateSmartFilter: protectedProcedure
    .input(
      layerInput.extend({
        filterId: z.string(),
        params: filterParamsInput.optional(),
        enabled: z.boolean().optional(),
        opacity: z.number().min(0).max(1).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const entry = layerOf(doc, input.layerId).smartFilters?.find(
          (f) => f.id === input.filterId,
        );
        if (entry) {
          if (input.params) entry.params = { ...entry.params, ...input.params };
          if (input.enabled !== undefined) entry.enabled = input.enabled;
          if (input.opacity !== undefined) entry.opacity = input.opacity;
        }
        return doc;
      }),
    ),
  deleteSmartFilter: protectedProcedure
    .input(layerInput.extend({ filterId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const layer = layerOf(doc, input.layerId);
        layer.smartFilters = (layer.smartFilters ?? []).filter((f) => f.id !== input.filterId);
        return doc;
      }),
    ),
  moveSmartFilter: protectedProcedure
    .input(layerInput.extend({ filterId: z.string(), direction: z.enum(['up', 'down']) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const filters = layerOf(doc, input.layerId).smartFilters ?? [];
        const i = filters.findIndex((f) => f.id === input.filterId);
        const j = input.direction === 'up' ? i - 1 : i + 1;
        if (i >= 0 && j >= 0 && j < filters.length)
          [filters[i], filters[j]] = [filters[j]!, filters[i]!];
        return doc;
      }),
    ),
  clearSmartFilters: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, (doc) => {
      layerOf(doc, input.layerId).smartFilters = [];
      return doc;
    }),
  ),
  retouchStroke: protectedProcedure
    .input(
      layerInput.extend({
        tool: z.enum([
          'clone',
          'heal',
          'spot-heal',
          'blur',
          'sharpen',
          'smudge',
          'dodge',
          'burn',
          'sponge-saturate',
          'sponge-desaturate',
          'liquify-forward',
          'liquify-twirl',
          'liquify-pucker',
          'liquify-bloat',
          'red-eye',
        ]),
        points: z
          .array(z.object({ x: z.number(), y: z.number() }))
          .min(1)
          .max(10000),
        size: z.number().min(1).max(1000),
        hardness: z.number().min(0).max(1),
        strength: z.number().min(0).max(1),
        source: z.object({ x: z.number(), y: z.number() }).optional(),
        range: z.enum(['shadows', 'midtones', 'highlights']).optional(),
        amount: z.number().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        doc.layers[i] = await applyRetouchStroke(
          layerOf(doc, input.layerId),
          omitUndefined(input),
          selectionMask(doc),
        );
        return doc;
      }),
    ),
  contentAwareFill: protectedProcedure
    .input(layerInput.extend({ output: z.enum(['current', 'new-layer']).optional() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const mask = selectionMask(doc);
        if (!mask) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Select an area first' });
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        const filled = await contentAwareFillLayer(layerOf(doc, input.layerId), mask);
        if (input.output === 'new-layer')
          doc.layers.splice(i + 1, 0, {
            ...filled,
            id: crypto.randomUUID(),
            name: 'Content-Aware Fill',
          });
        else doc.layers[i] = filled;
        return doc;
      }),
    ),
  patch: protectedProcedure
    .input(
      layerInput.extend({
        offset: z.object({ x: z.number(), y: z.number() }).nullable(),
        transparent: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const mask = selectionMask(doc);
        if (!mask) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Select an area first' });
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        doc.layers[i] = await patchLayer(
          layerOf(doc, input.layerId),
          mask,
          input.offset,
          input.transparent,
        );
        return doc;
      }),
    ),
  // --- Colour + print (slice 5) ---
  convertMode: protectedProcedure
    .input(
      idInput.extend({
        mode: z.enum([
          'rgb',
          'grayscale',
          'cmyk',
          'lab',
          'indexed',
          'duotone',
          'bitmap',
          'multichannel',
        ]),
        flatten: z.boolean().optional(),
        colors: z.number().int().min(2).max(256).optional(),
        dither: z.enum(['none', 'diffusion', 'pattern']).optional(),
        method: z.enum(['threshold', 'diffusion', 'pattern', 'halftone']).optional(),
        threshold: z.number().min(0).max(255).optional(),
        inkLimit: z.number().min(100).max(400).optional(),
        inks: z
          .array(z.object({ color: rgbInput, gamma: z.number().min(0.1).max(5).optional() }))
          .max(4)
          .optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) =>
        convertColorMode(doc, input.mode, omitUndefined(input)),
      ),
    ),
  setBitDepth: protectedProcedure
    .input(idInput.extend({ bitDepth: z.union([z.literal(8), z.literal(16), z.literal(32)]) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => ({ ...doc, bitDepth: input.bitDepth })),
    ),
  assignProfile: protectedProcedure
    .input(idInput.extend({ profile: z.enum(['srgb', 'adobe-rgb', 'prophoto', 'display-p3']) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => assignProfile(doc, input.profile)),
    ),
  convertProfile: protectedProcedure
    .input(
      idInput.extend({
        profile: z.enum(['srgb', 'adobe-rgb', 'prophoto', 'display-p3']),
        intent: z.enum(['perceptual', 'relative', 'saturation', 'absolute']).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) =>
        convertToProfile(doc, input.profile, input.intent),
      ),
    ),
  setProof: protectedProcedure
    .input(
      idInput.extend({
        proof: z
          .object({
            simulate: z.enum(['cmyk', 'srgb', 'adobe-rgb', 'prophoto', 'display-p3']),
            intent: z.enum(['perceptual', 'relative', 'saturation', 'absolute']),
            simulatePaper: z.boolean(),
            simulateBlackInk: z.boolean(),
            gamutWarning: z.boolean(),
          })
          .nullable(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => ({ ...doc, proof: input.proof })),
    ),
  proofPreview: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return proofPreview(
      doc,
      doc.proof ?? {
        simulate: 'cmyk',
        intent: 'relative',
        simulatePaper: false,
        simulateBlackInk: false,
        gamutWarning: false,
      },
    );
  }),
  histogram: protectedProcedure
    .input(idInput)
    .mutation(async ({ ctx, input }) => histogram(await load(ctx.session.user.id, input.id))),
  colorReadout: protectedProcedure
    .input(rgbInput)
    .query(({ input }) => colorReadout(input.r, input.g, input.b)),
  separations: protectedProcedure
    .input(idInput.extend({ inkLimit: z.number().min(100).max(400).optional() }))
    .mutation(async ({ ctx, input }) =>
      separations(await load(ctx.session.user.id, input.id), input.inkLimit),
    ),
  saveForWeb: protectedProcedure
    .input(
      idInput.extend({
        format: z.enum(['jpeg', 'png', 'gif', 'webp']),
        quality: z.number().int().min(1).max(100).optional(),
        width: z.number().int().min(1).max(16384).optional(),
        colors: z.number().int().min(2).max(256).optional(),
        matte: rgbInput.optional(),
        convertToSrgb: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const out = await saveForWeb(doc, omitUndefined(input));
      const ext = input.format === 'jpeg' ? 'jpg' : input.format;
      return {
        name: `${doc.name.replace(/\.[^.]+$/, '')}.${ext}`,
        dataBase64: out.buffer.toString('base64'),
        bytes: out.bytes,
        width: out.width,
        height: out.height,
      };
    }),
  exportPdf: protectedProcedure
    .input(
      idInput.extend({
        marks: z.boolean().optional(),
        outputIntent: z.string().max(120).optional(),
        quality: z.number().int().min(1).max(100).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      return {
        name: `${doc.name.replace(/\.[^.]+$/, '')}.pdf`,
        dataBase64: (await exportPdf(doc, omitUndefined(input))).toString('base64'),
      };
    }),
  runAction: protectedProcedure
    .input(
      idInput.extend({
        steps: z
          .array(
            z.discriminatedUnion('kind', [
              z.object({
                kind: z.literal('adjust'),
                brightness: z.number().min(-1).max(1).optional(),
                contrast: z.number().min(-1).max(1).optional(),
                saturation: z.number().min(-1).max(1).optional(),
                hue: z.number().min(-180).max(180).optional(),
                invert: z.boolean().optional(),
                grayscale: z.boolean().optional(),
              }),
              z.object({
                kind: z.literal('filter'),
                filter: filterIdInput,
                params: filterParamsInput.optional(),
              }),
              z.object({
                kind: z.literal('resize'),
                width: z.number().int().min(1).max(16384),
                height: z.number().int().min(1).max(16384),
              }),
              z.object({
                kind: z.literal('convertMode'),
                mode: z.enum([
                  'rgb',
                  'grayscale',
                  'cmyk',
                  'lab',
                  'indexed',
                  'duotone',
                  'bitmap',
                  'multichannel',
                ]),
                colors: z.number().int().min(2).max(256).optional(),
              }),
              z.object({
                kind: z.literal('convertProfile'),
                profile: z.enum(['srgb', 'adobe-rgb', 'prophoto', 'display-p3']),
                intent: z.enum(['perceptual', 'relative', 'saturation', 'absolute']).optional(),
              }),
              z.object({ kind: z.literal('flatten') }),
            ]),
          )
          .min(1)
          .max(100),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => runAction(doc, input.steps as never)),
    ),
  batchExport: protectedProcedure
    .input(
      z.object({
        ids: z.array(z.string()).min(1).max(50),
        format: z.enum(['jpeg', 'png', 'gif', 'webp']),
        quality: z.number().int().min(1).max(100).optional(),
        width: z.number().int().min(1).max(16384).optional(),
        nameTemplate: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const files = [];
      for (const [index, id] of input.ids.entries()) {
        const doc = await load(ctx.session.user.id, id);
        const out = await saveForWeb(doc, omitUndefined(input));
        const ext = input.format === 'jpeg' ? 'jpg' : input.format;
        const base = doc.name.replace(/\.[^.]+$/, '');
        const name = (input.nameTemplate ?? '{name}')
          .replaceAll('{name}', base)
          .replaceAll('{serial}', String(index + 1).padStart(3, '0'));
        files.push({
          name: `${name}.${ext}`,
          dataBase64: out.buffer.toString('base64'),
          bytes: out.bytes,
        });
      }
      return { files };
    }),
  fonts: protectedProcedure.query(() =>
    listFonts().map((f) => ({ family: f.family, styles: f.styles.map((s) => s.style) })),
  ),
  glyphs: protectedProcedure
    .input(
      z.object({
        family: z.string().max(100),
        query: z.string().max(100).default(''),
        offset: z.number().int().min(0).default(0),
        limit: z.number().int().min(1).max(500).default(120),
      }),
    )
    .query(({ input }) => listGlyphs(input.family, input.query, input.offset, input.limit)),
  addTextLayer: protectedProcedure
    .input(z.object({ id: z.string(), text: textParamsInput }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const { pngBase64 } = await renderTextLayer(doc, omitUndefined(input.text));
        doc.layers.push({
          id: crypto.randomUUID(),
          name: input.text.text.split('\n')[0]?.slice(0, 40) || 'Type',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          kind: 'text',
          text: omitUndefined(input.text),
          pngBase64,
        });
        return doc;
      }),
    ),
  updateText: protectedProcedure
    .input(layerInput.extend({ text: textParamsInput }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = layerOf(doc, input.layerId);
        layer.kind = 'text';
        layer.text = input.text;
        layer.pngBase64 = (await renderTextLayer(doc, omitUndefined(input.text))).pngBase64;
        return doc;
      }),
    ),
  addShapeLayer: protectedProcedure
    .input(z.object({ id: z.string(), shape: shapeParamsInput }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        doc.layers.push({
          id: crypto.randomUUID(),
          name: `Shape (${input.shape.shape})`,
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          kind: 'shape',
          shape: omitUndefined(input.shape),
          pngBase64: await renderShapeLayer(doc, omitUndefined(input.shape)),
        });
        return doc;
      }),
    ),
  updateShape: protectedProcedure
    .input(layerInput.extend({ shape: shapeParamsInput }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = layerOf(doc, input.layerId);
        layer.kind = 'shape';
        layer.shape = input.shape;
        layer.pngBase64 = await renderShapeLayer(doc, omitUndefined(input.shape));
        return doc;
      }),
    ),
  addFrameLayer: protectedProcedure
    .input(z.object({ id: z.string(), frame: frameParamsInput }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        doc.layers.push({
          id: crypto.randomUUID(),
          name: 'Frame',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          kind: 'frame',
          frame: omitUndefined(input.frame),
          pngBase64: await renderFrameLayer(doc, omitUndefined(input.frame)),
        });
        return doc;
      }),
    ),
  updateFrame: protectedProcedure
    .input(layerInput.extend({ frame: frameParamsInput }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = layerOf(doc, input.layerId);
        layer.kind = 'frame';
        layer.frame = input.frame;
        layer.pngBase64 = await renderFrameLayer(doc, omitUndefined(input.frame));
        return doc;
      }),
    ),
  savePath: protectedProcedure
    .input(z.object({ id: z.string(), name: z.string().min(1).max(100), path: pathInput }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        doc.paths = [
          ...(doc.paths ?? []),
          { id: crypto.randomUUID(), name: input.name, ...input.path },
        ];
        return doc;
      }),
    ),
  deletePath: protectedProcedure
    .input(z.object({ id: z.string(), pathId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        doc.paths = (doc.paths ?? []).filter((p) => p.id !== input.pathId);
        return doc;
      }),
    ),
  strokePath: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        pathId: z.string().optional(),
        path: pathInput.optional(),
        color: rgbInput,
        width: z.number().min(0.1).max(500),
        fill: rgbInput.optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const path = input.path
          ? { id: 'inline', name: 'Path', ...input.path }
          : doc.paths?.find((p) => p.id === input.pathId);
        if (!path) throw new TRPCError({ code: 'NOT_FOUND', message: 'Path not found' });
        doc.layers.push({
          id: crypto.randomUUID(),
          name: `${path.name} (stroked)`,
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: await renderPathLayer(doc, path, {
            stroke: { color: input.color, width: input.width },
            fill: input.fill,
          }),
        });
        return doc;
      }),
    ),
  pathToSelection: protectedProcedure
    .input(z.object({ id: z.string(), pathId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const path = doc.paths?.find((p) => p.id === input.pathId);
        if (!path) throw new TRPCError({ code: 'NOT_FOUND', message: 'Path not found' });
        const xs = path.points.map((p) => p.x);
        const ys = path.points.map((p) => p.y);
        doc.selection = {
          kind: 'polygon',
          x: Math.min(...xs),
          y: Math.min(...ys),
          width: Math.max(...xs) - Math.min(...xs),
          height: Math.max(...ys) - Math.min(...ys),
          points: path.points.map((p) => ({ x: p.x, y: p.y })),
        };
        return doc;
      }),
    ),
  selectionToPath: protectedProcedure
    .input(z.object({ id: z.string(), name: z.string().max(100).optional() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const path = selectionToPath(doc);
        if (!path) throw new TRPCError({ code: 'BAD_REQUEST', message: 'No selection' });
        if (input.name) path.name = input.name;
        doc.paths = [...(doc.paths ?? []), path];
        return doc;
      }),
    ),

  rawDevelop: protectedProcedure
    .input(
      layerInput.extend({
        settings: rawSettingsInput,
        masks: z.array(rawMaskInput).max(32).default([]),
        asNewLayer: z.boolean().default(false),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = layerOf(doc, input.layerId);
        const developed = await developLayer(
          doc,
          layer,
          input.settings as RawSettings,
          input.masks as RawMask[],
        );
        if (input.asNewLayer)
          doc.layers.push({
            ...developed,
            id: crypto.randomUUID(),
            name: `${layer.name} (Camera Raw)`,
          });
        else Object.assign(layer, developed);
        return doc;
      }),
    ),
  rawReset: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, (doc) => {
      const layer = layerOf(doc, input.layerId);
      if (layer.rawSourcePngBase64) layer.pngBase64 = layer.rawSourcePngBase64;
      layer.rawSettings = undefined;
      layer.rawMasks = undefined;
      return doc;
    }),
  ),
  rawClipping: protectedProcedure.input(layerInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    const layer = layerOf(doc, input.layerId);
    const sharp = (await import('sharp')).default;
    const { data } = await sharp(Buffer.from(layer.pngBase64, 'base64'))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return clippingStats(data);
  }),
  rawPresets: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return [...BUILTIN_RAW_PRESETS, ...(doc.rawPresets ?? [])];
  }),
  rawSavePreset: protectedProcedure
    .input(
      z.object({ id: z.string(), name: z.string().min(1).max(100), settings: rawSettingsInput }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        doc.rawPresets = [
          ...(doc.rawPresets ?? []),
          { id: crypto.randomUUID(), name: input.name, settings: input.settings as RawSettings },
        ];
        return doc;
      }),
    ),
  rawSnapshot: protectedProcedure
    .input(layerInput.extend({ name: z.string().min(1).max(100) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const layer = layerOf(doc, input.layerId);
        doc.rawSnapshots = [
          ...(doc.rawSnapshots ?? []),
          {
            id: crypto.randomUUID(),
            name: input.name,
            settings: layer.rawSettings ?? {},
            masks: layer.rawMasks ?? [],
          },
        ];
        return doc;
      }),
    ),
  rawApplySnapshot: protectedProcedure
    .input(layerInput.extend({ snapshotId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const snapshot = doc.rawSnapshots?.find((snap) => snap.id === input.snapshotId);
        if (!snapshot) throw new TRPCError({ code: 'NOT_FOUND', message: 'Snapshot not found' });
        const layer = layerOf(doc, input.layerId);
        Object.assign(layer, await developLayer(doc, layer, snapshot.settings, snapshot.masks));
        return doc;
      }),
    ),
  rawExportXmp: protectedProcedure.input(layerInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    const layer = layerOf(doc, input.layerId);
    return { xmp: settingsToXmp(layer.rawSettings ?? {}) };
  }),
  rawImportXmp: protectedProcedure
    .input(layerInput.extend({ xmp: z.string().max(1024 * 1024) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = layerOf(doc, input.layerId);
        const settings = parseXmpSettings(input.xmp);
        Object.assign(layer, await developLayer(doc, layer, settings, layer.rawMasks ?? []));
        return doc;
      }),
    ),
  importRaw: protectedProcedure
    .input(z.object({ name: z.string().max(200), dataBase64: b64 }))
    .mutation(async ({ ctx, input }) => {
      const { doc, format } = await importRawImage(
        input.name,
        Buffer.from(input.dataBase64, 'base64'),
      );
      await store(ctx.session.user.id, doc);
      return { ...doc, format };
    }),
  mergeHdr: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerIds: z.array(z.string()).min(2).max(16),
        exposuresEv: z.array(z.number().min(-10).max(10)).max(16).optional(),
        align: z.boolean().default(true),
        deghost: z.boolean().default(true),
        exposure: z.number().min(-5).max(5).optional(),
        gamma: z.number().min(0.2).max(3).optional(),
        detail: rawNum,
        shadow: rawNum,
        highlight: rawNum,
        vibrance: rawNum,
        saturation: rawNum,
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layers = input.layerIds.map((layerId) => layerOf(doc, layerId));
        const merged = await mergeHdrLayers(layers, omitUndefined(input));
        doc.bitDepth = 32;
        doc.layers.push({
          id: crypto.randomUUID(),
          name: 'HDR Merge',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: merged.pngBase64,
        });
        return doc;
      }),
    ),
  photomerge: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerIds: z.array(z.string()).min(2).max(16),
        layout: z
          .enum(['auto', 'perspective', 'cylindrical', 'spherical', 'collage', 'reposition'])
          .default('auto'),
        direction: z.enum(['horizontal', 'vertical']).default('horizontal'),
        blend: z.boolean().default(true),
        vignetteRemoval: z.boolean().default(false),
        contentAwareFill: z.boolean().default(false),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layers = input.layerIds.map((layerId) => layerOf(doc, layerId));
        const merged = await photomergeLayers(layers, input);
        for (const layer of doc.layers) layer.visible = false;
        doc.width = merged.width;
        doc.height = merged.height;
        doc.layers.push({
          id: crypto.randomUUID(),
          name: 'Photomerge Panorama',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: merged.pngBase64,
        });
        return doc;
      }),
    ),
  focusStack: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerIds: z.array(z.string()).min(2).max(32),
        align: z.boolean().default(true),
        seamless: z.boolean().default(true),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layers = input.layerIds.map((layerId) => layerOf(doc, layerId));
        const merged = await focusStackLayers(layers, input);
        doc.layers.push({
          id: crypto.randomUUID(),
          name: 'Focus Stack',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: merged.pngBase64,
        });
        return doc;
      }),
    ),
  stackStatistics: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerIds: z.array(z.string()).min(1).max(32),
        mode: z.enum([
          'mean',
          'median',
          'minimum',
          'maximum',
          'stddev',
          'range',
          'sum',
          'variance',
          'skewness',
          'kurtosis',
          'entropy',
        ]),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layers = input.layerIds.map((layerId) => layerOf(doc, layerId));
        const merged = await stackStatisticsLayers(layers, input.mode);
        doc.layers.push({
          id: crypto.randomUUID(),
          name: `Stack ${input.mode}`,
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: merged.pngBase64,
        });
        return doc;
      }),
    ),

  aiModels: protectedProcedure.query(() => ({ models: AI_MODELS, neuralFilters: NEURAL_FILTERS })),
  aiSelect: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        kind: z.enum(['subject', 'sky', 'background', 'people', 'landscape', 'object']),
        point: z.object({ x: z.number(), y: z.number() }).optional(),
        refine: z.number().int().min(0).max(8).default(1),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        await aiSelect(doc, input.kind, input.point, input.refine);
        recordProvenance(doc, `select-${input.kind}`, 'dockflow-segment');
        return doc;
      }),
    ),
  aiRemoveBackground: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, async (doc) => {
      await aiRemoveBackground(doc, layerOf(doc, input.layerId));
      recordProvenance(doc, 'remove-background', 'dockflow-segment');
      return doc;
    }),
  ),
  aiSkyReplace: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        preset: z.enum(['blue', 'sunset', 'storm', 'dawn', 'night']).default('blue'),
        foregroundLighting: z.number().min(0).max(1).default(0.4),
        customSkyBase64: b64.optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        doc.layers.push(
          await aiSkyReplace(doc, input.preset, input.foregroundLighting, input.customSkyBase64),
        );
        recordProvenance(doc, 'sky-replacement', 'dockflow-generative', { generated: true });
        return doc;
      }),
    ),
  aiNeuralFilter: protectedProcedure
    .input(
      layerInput.extend({
        filter: z.enum([
          'skin-smoothing',
          'jpeg-artifacts',
          'photo-restoration',
          'colorize',
          'depth-blur',
          'harmonization',
          'landscape-mixer',
          'style-transfer',
          'makeup-transfer',
          'smart-portrait',
          'depth-haze',
          'colour-transfer',
          'denoise',
          'enhance-detail',
        ]),
        strength: z.number().min(0).max(1).default(0.7),
        preset: z.string().max(40).optional(),
        referenceLayerId: z.string().optional(),
        output: z.enum(['current', 'new-layer', 'smart-filter', 'mask']).default('new-layer'),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = layerOf(doc, input.layerId);
        const raw = await aiRawOf(layer.pngBase64);
        const reference = input.referenceLayerId
          ? (await aiRawOf(layerOf(doc, input.referenceLayerId).pngBase64)).data
          : undefined;
        const out = await neuralFilterRaw(
          raw.data,
          raw.width,
          raw.height,
          input.filter,
          input.strength,
          reference,
          input.preset,
        );
        const pngBase64 = await aiPngOf(out, raw.width, raw.height);
        if (input.output === 'current') layer.pngBase64 = pngBase64;
        else if (input.output === 'mask') {
          layer.maskPngBase64 = pngBase64;
          layer.maskEnabled = true;
        } else
          doc.layers.push({
            id: crypto.randomUUID(),
            name: `Neural: ${input.filter}`,
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            pngBase64,
          });
        recordProvenance(doc, `neural-${input.filter}`, 'dockflow-neural', { generated: true });
        return doc;
      }),
    ),
  aiGenerativeFill: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        prompt: z.string().min(1).max(500),
        seed: z.number().int().optional(),
        variations: z.number().int().min(1).max(6).default(3),
        referenceLayerId: z.string().optional(),
        remove: z.boolean().default(false),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = await aiGenerativeFill(doc, input.prompt, input);
        doc.layers.push(layer);
        recordProvenance(
          doc,
          input.remove ? 'generative-remove' : 'generative-fill',
          'dockflow-generative',
          {
            prompt: input.prompt,
            seed: layer.generative?.seed,
            generated: true,
          },
        );
        return doc;
      }),
    ),
  aiGenerativeExpand: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        prompt: z.string().min(1).max(500),
        left: z.number().int().min(0).max(4096).default(0),
        top: z.number().int().min(0).max(4096).default(0),
        right: z.number().int().min(0).max(4096).default(0),
        bottom: z.number().int().min(0).max(4096).default(0),
        seed: z.number().int().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = await aiGenerativeExpand(doc, input.prompt, input, input.seed);
        doc.layers.push(layer);
        recordProvenance(doc, 'generative-expand', 'dockflow-generative', {
          prompt: input.prompt,
          seed: layer.generative?.seed,
          generated: true,
        });
        return doc;
      }),
    ),
  aiSelectVariation: protectedProcedure
    .input(
      layerInput.extend({
        index: z.number().int().min(0).max(5),
        rating: z.number().int().min(0).max(5).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const layer = layerOf(doc, input.layerId);
        const variation = layer.generative?.variations[input.index];
        if (!layer.generative || !variation)
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Not a generative layer variation' });
        layer.generative.variationIndex = input.index;
        if (input.rating !== undefined) variation.rating = input.rating;
        layer.pngBase64 = variation.pngBase64;
        return doc;
      }),
    ),
  aiUpscale: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        factor: z.number().min(1).max(4).default(2),
        enhance: z.boolean().default(true),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        await aiUpscale(doc, input.factor, input.enhance);
        recordProvenance(doc, `upscale-${input.factor}x`, 'dockflow-upscale', { generated: true });
        return doc;
      }),
    ),
  aiProvenance: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return { manifest: provenanceManifest(doc), promptHistory: doc.aiPromptHistory ?? [] };
  }),
  aiVerifyCredentials: protectedProcedure
    .input(z.object({ id: z.string(), pngBase64: b64.optional() }))
    .query(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const embedded = input.pngBase64
        ? extractCredentials(Buffer.from(input.pngBase64, 'base64'))
        : null;
      return { ...verifyProvenance(doc), embedded };
    }),
  aiExportWithCredentials: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    const png = embedCredentials(await exportPng(doc), provenanceManifest(doc));
    return { pngBase64: png.toString('base64'), manifest: provenanceManifest(doc) };
  }),
  // --- Slice 9: history, snapshots, analysis & measurement (§18/§19) ---
  historyState: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const access = await requireAccess(ctx.session.user.id, input.id);
    const doc = access.doc;
    const history = await loadHistory(access.ownerId, input.id);
    const summarize = (states: HistoryState[]) => states.map((s) => ({ label: s.label, at: s.at }));
    return {
      undoDepth: history.undo.length,
      redoDepth: history.redo.length,
      undoStates: summarize(history.undo),
      redoStates: summarize(history.redo),
      options: historyOptionsOf(doc),
      snapshots: (doc.snapshots ?? []).map((s) => ({
        id: s.id,
        name: s.name,
        kind: s.kind,
        createdAt: s.createdAt,
        width: s.width,
        height: s.height,
        layerCount: s.layers.length,
      })),
      editLog: doc.editLog ?? [],
    };
  }),
  undo: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const userId = ctx.session.user.id;
    const access = await requireAccess(userId, input.id, true);
    const history = await loadHistory(access.ownerId, input.id);
    const previous = history.undo.pop();
    if (!previous) return load(userId, input.id);
    history.redo.push({
      label: previous.label,
      at: new Date().toISOString(),
      doc: await load(userId, input.id),
    });
    await storeHistory(access.ownerId, input.id, history);
    return store(userId, previous.doc);
  }),
  redo: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const userId = ctx.session.user.id;
    const access = await requireAccess(userId, input.id, true);
    const history = await loadHistory(access.ownerId, input.id);
    const next = history.redo.pop();
    if (!next) return load(userId, input.id);
    history.undo.push({
      label: next.label,
      at: new Date().toISOString(),
      doc: await load(userId, input.id),
    });
    await storeHistory(access.ownerId, input.id, history);
    return store(userId, next.doc);
  }),
  /** Click-to-revert: negative steps undo, positive steps redo. */
  historyJump: protectedProcedure
    .input(z.object({ id: z.string(), steps: z.number().int().min(-200).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const access = await requireAccess(userId, input.id, true);
      const history = await loadHistory(access.ownerId, input.id);
      let current = await load(userId, input.id);
      let remaining = input.steps;
      while (remaining < 0 && history.undo.length) {
        const previous = history.undo.pop()!;
        history.redo.push({ label: previous.label, at: new Date().toISOString(), doc: current });
        current = previous.doc;
        remaining++;
      }
      while (remaining > 0 && history.redo.length) {
        const next = history.redo.pop()!;
        history.undo.push({ label: next.label, at: new Date().toISOString(), doc: current });
        current = next.doc;
        remaining--;
      }
      await storeHistory(access.ownerId, input.id, history);
      return store(userId, current);
    }),
  purgeHistory: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const access = await requireAccess(ctx.session.user.id, input.id, true);
    await storeHistory(access.ownerId, input.id, { undo: [], redo: [] });
    return { purged: true };
  }),
  setHistoryOptions: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        states: z.number().int().min(1).max(1000).optional(),
        autoFirstSnapshot: z.boolean().optional(),
        snapshotOnSave: z.boolean().optional(),
        nonLinear: z.boolean().optional(),
        visibilityUndoable: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          doc.historyOptions = clampHistoryOptions({ ...historyOptionsOf(doc), ...input });
          return doc;
        },
        'History options',
      ),
    ),
  createSnapshot: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(200),
        kind: z.enum(['full', 'merged', 'layer']).default('full'),
        layerId: z.string().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        async (doc) => {
          const layers =
            input.kind === 'merged'
              ? [
                  {
                    id: crypto.randomUUID(),
                    name: 'Merged',
                    visible: true,
                    opacity: 1,
                    blendMode: 'normal' as const,
                    pngBase64: (await exportPng(doc)).toString('base64'),
                  },
                ]
              : input.kind === 'layer'
                ? [structuredClone(layerOf(doc, input.layerId ?? ''))]
                : structuredClone(doc.layers);
          doc.snapshots = [
            ...(doc.snapshots ?? []),
            {
              id: crypto.randomUUID(),
              name: input.name,
              kind: input.kind,
              createdAt: new Date().toISOString(),
              width: doc.width,
              height: doc.height,
              layers,
              selection: doc.selection ?? null,
            },
          ].slice(-50);
          return doc;
        },
        `Snapshot ${input.name}`,
      ),
    ),
  renameSnapshot: protectedProcedure
    .input(z.object({ id: z.string(), snapshotId: z.string(), name: z.string().min(1).max(200) }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const snapshot = (doc.snapshots ?? []).find((s) => s.id === input.snapshotId);
          if (!snapshot) throw new TRPCError({ code: 'NOT_FOUND', message: 'Snapshot not found' });
          snapshot.name = input.name;
          return doc;
        },
        'Rename snapshot',
      ),
    ),
  deleteSnapshot: protectedProcedure
    .input(z.object({ id: z.string(), snapshotId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          doc.snapshots = (doc.snapshots ?? []).filter((s) => s.id !== input.snapshotId);
          return doc;
        },
        'Delete snapshot',
      ),
    ),
  restoreSnapshot: protectedProcedure
    .input(z.object({ id: z.string(), snapshotId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const snapshot = (doc.snapshots ?? []).find((s) => s.id === input.snapshotId);
          if (!snapshot) throw new TRPCError({ code: 'NOT_FOUND', message: 'Snapshot not found' });
          doc.width = snapshot.width;
          doc.height = snapshot.height;
          doc.layers = structuredClone(snapshot.layers);
          doc.selection = snapshot.selection ?? null;
          return doc;
        },
        'Restore snapshot',
      ),
    ),
  /** New document from a snapshot (Photoshop duplicate state/snapshot). */
  documentFromSnapshot: protectedProcedure
    .input(
      z.object({ id: z.string(), snapshotId: z.string(), name: z.string().max(200).optional() }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const snapshot = (doc.snapshots ?? []).find((s) => s.id === input.snapshotId);
      if (!snapshot) throw new TRPCError({ code: 'NOT_FOUND', message: 'Snapshot not found' });
      return store(ctx.session.user.id, {
        ...structuredClone(doc),
        id: crypto.randomUUID(),
        name: input.name ?? `${doc.name} (${snapshot.name})`,
        width: snapshot.width,
        height: snapshot.height,
        layers: structuredClone(snapshot.layers),
        selection: snapshot.selection ?? null,
        snapshots: [],
        editLog: [
          { at: new Date().toISOString(), action: `Created from snapshot ${snapshot.name}` },
        ],
      });
    }),
  /** History / art-history brush painting from a snapshot source. */
  historyBrush: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerId: z.string(),
        snapshotId: z.string().optional(),
        points: z
          .array(z.object({ x: z.number(), y: z.number() }))
          .min(1)
          .max(5000),
        size: z.number().min(1).max(2000).default(40),
        hardness: z.number().min(0).max(1).default(0.5),
        opacity: z.number().min(0).max(1).default(1),
        mode: z.enum(['history', 'art-history']).default('history'),
        seed: z.number().int().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        async (doc) => {
          const snapshot = input.snapshotId
            ? (doc.snapshots ?? []).find((s) => s.id === input.snapshotId)
            : (doc.snapshots ?? [])[0];
          if (!snapshot)
            throw new TRPCError({
              code: 'NOT_FOUND',
              message: 'No snapshot to paint from; create a snapshot first',
            });
          const sourcePng =
            snapshot.kind === 'full'
              ? (
                  await exportPng({
                    ...doc,
                    width: snapshot.width,
                    height: snapshot.height,
                    layers: snapshot.layers,
                  })
                ).toString('base64')
              : snapshot.layers[0]!.pngBase64;
          const layer = layerOf(doc, input.layerId);
          const painted = await historyBrushStroke(doc, layer, sourcePng, input);
          doc.layers = doc.layers.map((l) => (l.id === layer.id ? painted : l));
          return doc;
        },
        input.mode === 'art-history' ? 'Art history brush' : 'History brush',
      ),
    ),
  setMeasurementScale: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        scale: z
          .object({
            pixels: z.number().positive().max(1_000_000),
            logicalLength: z.number().positive().max(1_000_000),
            unit: z.string().min(1).max(20),
          })
          .nullable(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          doc.measurementScale = input.scale;
          return doc;
        },
        'Set measurement scale',
      ),
    ),
  addColorSampler: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        x: z.number().int().min(0).max(100_000),
        y: z.number().int().min(0).max(100_000),
        size: z.number().int().min(1).max(101).default(3),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const samplers = doc.colorSamplers ?? [];
          if (samplers.length >= 10)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Maximum 10 colour samplers' });
          doc.colorSamplers = [
            ...samplers,
            { id: crypto.randomUUID(), x: input.x, y: input.y, size: input.size },
          ];
          return doc;
        },
        'Add colour sampler',
      ),
    ),
  deleteColorSampler: protectedProcedure
    .input(z.object({ id: z.string(), samplerId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          doc.colorSamplers = (doc.colorSamplers ?? []).filter((s) => s.id !== input.samplerId);
          return doc;
        },
        'Delete colour sampler',
      ),
    ),
  clearColorSamplers: protectedProcedure.input(idInput).mutation(({ ctx, input }) =>
    mutate(
      ctx.session.user.id,
      input.id,
      (doc) => {
        doc.colorSamplers = [];
        return doc;
      },
      'Clear colour samplers',
    ),
  ),
  samplerReadouts: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => samplerReadouts(await load(ctx.session.user.id, input.id))),
  createCountGroup: protectedProcedure
    .input(z.object({ id: z.string(), name: z.string().min(1).max(200), color: rgbInput }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          doc.countGroups = [
            ...(doc.countGroups ?? []),
            { id: crypto.randomUUID(), name: input.name, color: input.color, marks: [] },
          ].slice(-50);
          return doc;
        },
        'Create count group',
      ),
    ),
  updateCountGroup: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        groupId: z.string(),
        name: z.string().min(1).max(200).optional(),
        color: rgbInput.optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const group = (doc.countGroups ?? []).find((g) => g.id === input.groupId);
          if (!group) throw new TRPCError({ code: 'NOT_FOUND', message: 'Count group not found' });
          if (input.name) group.name = input.name;
          if (input.color) group.color = input.color;
          return doc;
        },
        'Update count group',
      ),
    ),
  addCountMark: protectedProcedure
    .input(z.object({ id: z.string(), groupId: z.string(), x: z.number(), y: z.number() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const group = (doc.countGroups ?? []).find((g) => g.id === input.groupId);
          if (!group) throw new TRPCError({ code: 'NOT_FOUND', message: 'Count group not found' });
          group.marks = [...group.marks, { x: input.x, y: input.y }].slice(-10_000);
          return doc;
        },
        'Count mark',
      ),
    ),
  deleteCountMark: protectedProcedure
    .input(z.object({ id: z.string(), groupId: z.string(), index: z.number().int().min(0) }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const group = (doc.countGroups ?? []).find((g) => g.id === input.groupId);
          if (!group) throw new TRPCError({ code: 'NOT_FOUND', message: 'Count group not found' });
          group.marks = group.marks.filter((_, i) => i !== input.index);
          return doc;
        },
        'Delete count mark',
      ),
    ),
  clearCountGroup: protectedProcedure
    .input(z.object({ id: z.string(), groupId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const group = (doc.countGroups ?? []).find((g) => g.id === input.groupId);
          if (group) group.marks = [];
          return doc;
        },
        'Clear count group',
      ),
    ),
  deleteCountGroup: protectedProcedure
    .input(z.object({ id: z.string(), groupId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          doc.countGroups = (doc.countGroups ?? []).filter((g) => g.id !== input.groupId);
          return doc;
        },
        'Delete count group',
      ),
    ),
  countSummary: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return countGroupSummary(doc.countGroups ?? []);
  }),
  recordMeasurement: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        kind: z.enum(['distance', 'angle', 'area', 'count', 'selection', 'ruler']),
        label: z.string().min(1).max(200),
        pixels: z.number().finite(),
        detail: z.string().max(500).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const { logical, unit } = toLogical(
            input.pixels,
            input.kind,
            doc.measurementScale ?? null,
            doc.resolution ?? 72,
          );
          doc.measurements = [
            ...(doc.measurements ?? []),
            {
              id: crypto.randomUUID(),
              kind: input.kind,
              label: input.label,
              pixels: input.pixels,
              logical,
              unit,
              recordedAt: new Date().toISOString(),
              ...(input.detail ? { detail: input.detail } : {}),
            },
          ].slice(-1000);
          return doc;
        },
        'Record measurement',
      ),
    ),
  measureDistance: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        a: z.object({ x: z.number(), y: z.number() }),
        b: z.object({ x: z.number(), y: z.number() }),
        label: z.string().max(200).default('Distance'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const pixels = distancePx(input.a, input.b);
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        (d) => {
          const { logical, unit } = toLogical(
            pixels,
            'distance',
            d.measurementScale ?? null,
            d.resolution ?? 72,
          );
          d.measurements = [
            ...(d.measurements ?? []),
            {
              id: crypto.randomUUID(),
              kind: 'distance' as const,
              label: input.label,
              pixels,
              logical,
              unit,
              recordedAt: new Date().toISOString(),
              detail: `(${input.a.x},${input.a.y}) to (${input.b.x},${input.b.y})`,
            },
          ].slice(-1000);
          return d;
        },
        'Measure distance',
      );
      return { doc, pixels, measurement: doc.measurements![doc.measurements!.length - 1] };
    }),
  measureAngle: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        vertex: z.object({ x: z.number(), y: z.number() }),
        a: z.object({ x: z.number(), y: z.number() }),
        b: z.object({ x: z.number(), y: z.number() }),
        label: z.string().max(200).default('Angle'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const degrees = angleDegrees(input.vertex, input.a, input.b);
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        (d) => {
          d.measurements = [
            ...(d.measurements ?? []),
            {
              id: crypto.randomUUID(),
              kind: 'angle' as const,
              label: input.label,
              pixels: degrees,
              logical: degrees,
              unit: 'deg',
              recordedAt: new Date().toISOString(),
            },
          ].slice(-1000);
          return d;
        },
        'Measure angle',
      );
      return { doc, degrees, measurement: doc.measurements![doc.measurements!.length - 1] };
    }),
  measurePolygon: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        points: z
          .array(z.object({ x: z.number(), y: z.number() }))
          .min(3)
          .max(1000),
        label: z.string().max(200).default('Polygon'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const areaPx = polygonAreaPx(input.points);
      const perimeterPx = polygonPerimeterPx(input.points);
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        (d) => {
          const at = new Date().toISOString();
          const area = toLogical(areaPx, 'area', d.measurementScale ?? null, d.resolution ?? 72);
          const perimeter = toLogical(
            perimeterPx,
            'distance',
            d.measurementScale ?? null,
            d.resolution ?? 72,
          );
          d.measurements = [
            ...(d.measurements ?? []),
            {
              id: crypto.randomUUID(),
              kind: 'area' as const,
              label: `${input.label} area`,
              pixels: areaPx,
              logical: area.logical,
              unit: area.unit,
              recordedAt: at,
            },
            {
              id: crypto.randomUUID(),
              kind: 'distance' as const,
              label: `${input.label} perimeter`,
              pixels: perimeterPx,
              logical: perimeter.logical,
              unit: perimeter.unit,
              recordedAt: at,
            },
          ].slice(-1000);
          return d;
        },
        'Measure polygon',
      );
      return { doc, areaPx, perimeterPx };
    }),
  measureSelection: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => measureSelection(await load(ctx.session.user.id, input.id))),
  recordSelectionMeasurement: protectedProcedure
    .input(z.object({ id: z.string(), label: z.string().max(200).default('Selection') }))
    .mutation(async ({ ctx, input }) => {
      const before = await load(ctx.session.user.id, input.id);
      const measured = await measureSelection(before);
      if (!measured)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'No active selection to measure' });
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        (d) => {
          d.measurements = [
            ...(d.measurements ?? []),
            {
              id: crypto.randomUUID(),
              kind: 'selection' as const,
              label: input.label,
              pixels: measured.areaPx,
              logical: measured.area.logical,
              unit: measured.area.unit,
              recordedAt: new Date().toISOString(),
              detail: `perimeter ${measured.perimeterPx}px, centroid (${measured.centroid.x.toFixed(1)},${measured.centroid.y.toFixed(1)})`,
            },
          ].slice(-1000);
          return d;
        },
        'Record selection measurement',
      );
      return { doc, measured };
    }),
  measurementLog: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    const entries = doc.measurements ?? [];
    return { entries, csv: measurementLogCsv(entries) };
  }),
  deleteMeasurement: protectedProcedure
    .input(z.object({ id: z.string(), measurementId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          doc.measurements = (doc.measurements ?? []).filter((m) => m.id !== input.measurementId);
          return doc;
        },
        'Delete measurement',
      ),
    ),
  clearMeasurements: protectedProcedure.input(idInput).mutation(({ ctx, input }) =>
    mutate(
      ctx.session.user.id,
      input.id,
      (doc) => {
        doc.measurements = [];
        return doc;
      },
      'Clear measurements',
    ),
  ),
  /** DICOM window/level + FITS stretch display transform as a new layer. */
  windowLevel: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        mode: z.enum(['window', 'asinh', 'log', 'sqrt', 'histogram-equalize']).default('window'),
        center: z.number().min(-1000).max(1000).default(128),
        width: z.number().positive().max(4000).default(255),
        invert: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        async (doc) => {
          doc.layers.push({
            id: crypto.randomUUID(),
            name: `Window/level (${input.mode})`,
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            pngBase64: await windowLevelLayer(doc, input),
          });
          return doc;
        },
        'Window/level',
      ),
    ),
  // ---- Slice 10: frame/video timeline + variables ----
  timelineState: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    const timeline = clampTimeline(doc.timeline ?? structuredClone(DEFAULT_TIMELINE));
    return {
      timeline,
      durationMs: timelineDurationMs(timeline),
      durationSec: timelineDurationSec(timeline),
      cinemagraph: cinemagraphPlan(timeline),
      variables: doc.variables ?? [],
      dataSets: doc.dataSets ?? [],
      dataSetIssues: validateDataSets(doc.variables ?? [], doc.dataSets ?? []),
    };
  }),
  setTimeline: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        kind: z.enum(['frames', 'video']).optional(),
        fps: z.number().min(1).max(120).optional(),
        loopCount: z.number().int().min(0).max(65535).optional(),
        workArea: z
          .object({ startFrame: z.number().int().min(0), endFrame: z.number().int().min(0) })
          .nullable()
          .optional(),
        onionSkin: z
          .object({
            enabled: z.boolean(),
            before: z.number().int().min(0).max(10),
            after: z.number().int().min(0).max(10),
            opacity: z.number().min(0.05).max(1),
          })
          .optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const timeline: ImageTimeline = {
            ...(doc.timeline ?? structuredClone(DEFAULT_TIMELINE)),
            ...(input.kind ? { kind: input.kind } : {}),
            ...(input.fps ? { fps: input.fps } : {}),
            ...(input.loopCount !== undefined ? { loopCount: input.loopCount } : {}),
            ...(input.workArea !== undefined ? { workArea: input.workArea } : {}),
            ...(input.onionSkin ? { onionSkin: input.onionSkin } : {}),
          };
          doc.timeline = clampTimeline(timeline);
          return doc;
        },
        'Timeline settings',
      ),
    ),
  createFrameAnimation: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        fromLayers: z.boolean().default(false),
        delayMs: z.number().min(0).max(60000).default(100),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const stateOf = (onlyId?: string) =>
            Object.fromEntries(
              doc.layers.map((l) => [
                l.id,
                { visible: onlyId ? l.id === onlyId : l.visible, opacity: l.opacity },
              ]),
            );
          const frames = input.fromLayers
            ? doc.layers.map((l, i) => ({
                id: crypto.randomUUID(),
                name: `Frame ${i + 1} (${l.name})`,
                delayMs: input.delayMs,
                layerState: stateOf(l.id),
              }))
            : [
                {
                  id: crypto.randomUUID(),
                  name: 'Frame 1',
                  delayMs: input.delayMs,
                  layerState: stateOf(),
                },
              ];
          doc.timeline = clampTimeline({
            ...(doc.timeline ?? structuredClone(DEFAULT_TIMELINE)),
            kind: 'frames',
            frames,
          });
          return doc;
        },
        input.fromLayers ? 'Make frames from layers' : 'Create frame animation',
      ),
    ),
  addFrame: protectedProcedure
    .input(z.object({ id: z.string(), duplicateIndex: z.number().int().min(0).optional() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const timeline = doc.timeline ?? structuredClone(DEFAULT_TIMELINE);
          const source =
            input.duplicateIndex !== undefined
              ? timeline.frames[input.duplicateIndex]
              : timeline.frames[timeline.frames.length - 1];
          const frame = source
            ? { ...structuredClone(source), id: crypto.randomUUID(), name: `${source.name} copy` }
            : {
                id: crypto.randomUUID(),
                name: 'Frame 1',
                delayMs: 100,
                layerState: Object.fromEntries(
                  doc.layers.map((l) => [l.id, { visible: l.visible, opacity: l.opacity }]),
                ),
              };
          timeline.frames.push(frame);
          doc.timeline = clampTimeline(timeline);
          return doc;
        },
        'Add frame',
      ),
    ),
  deleteFrame: protectedProcedure
    .input(z.object({ id: z.string(), index: z.number().int().min(0) }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          if (doc.timeline) doc.timeline.frames.splice(input.index, 1);
          return doc;
        },
        'Delete frame',
      ),
    ),
  setFrameDelay: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        index: z.number().int().min(0).optional(),
        delayMs: z.number().min(0).max(60000),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          for (const [i, frame] of (doc.timeline?.frames ?? []).entries())
            if (input.index === undefined || input.index === i) frame.delayMs = input.delayMs;
          return doc;
        },
        'Frame delay',
      ),
    ),
  reorderFrame: protectedProcedure
    .input(z.object({ id: z.string(), from: z.number().int().min(0), to: z.number().int().min(0) }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const frames = doc.timeline?.frames ?? [];
          const [moved] = frames.splice(input.from, 1);
          if (moved) frames.splice(Math.min(input.to, frames.length), 0, moved);
          return doc;
        },
        'Reorder frame',
      ),
    ),
  reverseFrames: protectedProcedure.input(idInput).mutation(({ ctx, input }) =>
    mutate(
      ctx.session.user.id,
      input.id,
      (doc) => {
        doc.timeline?.frames.reverse();
        return doc;
      },
      'Reverse frames',
    ),
  ),
  tweenFrames: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        fromIndex: z.number().int().min(0),
        steps: z.number().int().min(1).max(200),
        position: z.boolean().default(true),
        opacity: z.boolean().default(true),
        effects: z.boolean().default(true),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const frames = doc.timeline?.frames ?? [];
          const a = frames[input.fromIndex];
          const b = frames[input.fromIndex + 1];
          if (!a || !b)
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Tween needs two adjacent frames',
            });
          frames.splice(
            input.fromIndex + 1,
            0,
            ...tweenFrames(a, b, input.steps, input, () => crypto.randomUUID()),
          );
          if (doc.timeline) doc.timeline = clampTimeline(doc.timeline);
          return doc;
        },
        'Tween animation',
      ),
    ),
  optimizeAnimation: protectedProcedure.input(idInput).mutation(({ ctx, input }) =>
    mutate(
      ctx.session.user.id,
      input.id,
      (doc) => {
        if (doc.timeline) doc.timeline.frames = optimizeFrames(doc.timeline.frames);
        return doc;
      },
      'Optimise animation',
    ),
  ),
  flattenFramesIntoLayers: protectedProcedure.input(idInput).mutation(({ ctx, input }) =>
    mutate(
      ctx.session.user.id,
      input.id,
      async (doc) => {
        const frames = doc.timeline?.frames ?? [];
        for (const frame of frames)
          doc.layers.push({
            id: crypto.randomUUID(),
            name: frame.name,
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            pngBase64: (await renderFramePng(doc, frame)).toString('base64'),
          });
        return doc;
      },
      'Flatten frames into layers',
    ),
  ),
  framePreview: protectedProcedure
    .input(z.object({ id: z.string(), index: z.number().int().min(0) }))
    .query(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const timeline = clampTimeline(doc.timeline ?? structuredClone(DEFAULT_TIMELINE));
      const frame = timeline.frames[input.index];
      if (!frame) throw new TRPCError({ code: 'NOT_FOUND', message: 'Frame not found' });
      const onion = [];
      for (const skin of onionSkinPlan(timeline, input.index)) {
        const skinFrame = timeline.frames[skin.index]!;
        onion.push({
          index: skin.index,
          opacity: skin.opacity,
          pngBase64: (await renderFramePng(doc, skinFrame)).toString('base64'),
        });
      }
      return { pngBase64: (await renderFramePng(doc, frame)).toString('base64'), onion };
    }),
  applyFrame: protectedProcedure
    .input(z.object({ id: z.string(), index: z.number().int().min(0) }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        async (doc) => {
          const frame = doc.timeline?.frames[input.index];
          if (!frame) throw new TRPCError({ code: 'NOT_FOUND', message: 'Frame not found' });
          const at = await docAtFrame(doc, frame);
          doc.layers = at.layers;
          return doc;
        },
        'Apply frame state',
      ),
    ),
  addVideoClip: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerId: z.string(),
        name: z.string().max(200).optional(),
        startSec: z.number().min(0).default(0),
        durationSec: z.number().positive().max(86400).default(5),
        sourceFps: z.number().min(1).max(240).default(24),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const layer = layerOf(doc, input.layerId);
          const timeline = doc.timeline ?? structuredClone(DEFAULT_TIMELINE);
          timeline.kind = 'video';
          timeline.clips.push({
            id: crypto.randomUUID(),
            layerId: layer.id,
            name: input.name ?? layer.name,
            startSec: input.startSec,
            durationSec: input.durationSec,
            inSec: 0,
            outSec: input.durationSec,
            sourceFps: input.sourceFps,
            interpretFps: input.sourceFps,
            alphaMode: 'straight',
            keyframes: [],
          });
          doc.timeline = clampTimeline(timeline);
          return doc;
        },
        'Add video clip',
      ),
    ),
  importVideo: protectedProcedure
    .input(z.object({ id: z.string(), name: z.string().max(200), dataBase64: b64 }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        async (doc) => {
          const probe = await probeVideo(input.dataBase64);
          const poster = await extractVideoFrame(input.dataBase64, 0, doc.width, doc.height);
          const layer = {
            id: crypto.randomUUID(),
            name: input.name,
            visible: true,
            opacity: 1,
            blendMode: 'normal' as const,
            pngBase64: poster,
          };
          doc.layers.push(layer);
          const timeline = doc.timeline ?? structuredClone(DEFAULT_TIMELINE);
          timeline.kind = 'video';
          timeline.clips.push({
            id: crypto.randomUUID(),
            layerId: layer.id,
            name: input.name,
            startSec: 0,
            durationSec: probe.durationSec || 5,
            inSec: 0,
            outSec: probe.durationSec || 5,
            sourceFps: probe.fps || 24,
            interpretFps: probe.fps || 24,
            alphaMode: 'straight',
            keyframes: [],
          });
          doc.timeline = clampTimeline(timeline);
          return doc;
        },
        'Import video',
      ),
    ),
  replaceFootage: protectedProcedure
    .input(z.object({ id: z.string(), clipId: z.string(), dataBase64: b64 }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        async (doc) => {
          const clip = doc.timeline?.clips.find((c) => c.id === input.clipId);
          if (!clip) throw new TRPCError({ code: 'NOT_FOUND', message: 'Clip not found' });
          const probe = await probeVideo(input.dataBase64);
          const layer = layerOf(doc, clip.layerId);
          layer.pngBase64 = await extractVideoFrame(
            input.dataBase64,
            clip.inSec,
            doc.width,
            doc.height,
          );
          clip.outSec = Math.max(clip.inSec + clip.durationSec, probe.durationSec);
          clip.sourceFps = probe.fps || clip.sourceFps;
          return doc;
        },
        'Replace footage',
      ),
    ),
  interpretFootage: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        clipId: z.string(),
        interpretFps: z.number().min(1).max(240).optional(),
        alphaMode: z.enum(['straight', 'premultiplied', 'ignore']).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const clip = doc.timeline?.clips.find((c) => c.id === input.clipId);
          if (!clip) throw new TRPCError({ code: 'NOT_FOUND', message: 'Clip not found' });
          if (input.interpretFps) clip.interpretFps = input.interpretFps;
          if (input.alphaMode) clip.alphaMode = input.alphaMode;
          return doc;
        },
        'Interpret footage',
      ),
    ),
  trimClip: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        clipId: z.string(),
        edge: z.enum(['head', 'tail']),
        deltaSec: z.number().min(-86400).max(86400),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const timeline = doc.timeline;
          const index = timeline?.clips.findIndex((c) => c.id === input.clipId) ?? -1;
          if (!timeline || index < 0)
            throw new TRPCError({ code: 'NOT_FOUND', message: 'Clip not found' });
          timeline.clips[index] = trimClip(timeline.clips[index]!, input.edge, input.deltaSec);
          doc.timeline = clampTimeline(timeline);
          return doc;
        },
        'Trim clip',
      ),
    ),
  splitClipAt: protectedProcedure
    .input(z.object({ id: z.string(), clipId: z.string(), atSec: z.number().min(0) }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const timeline = doc.timeline;
          const index = timeline?.clips.findIndex((c) => c.id === input.clipId) ?? -1;
          if (!timeline || index < 0)
            throw new TRPCError({ code: 'NOT_FOUND', message: 'Clip not found' });
          const parts = splitClip(timeline.clips[index]!, input.atSec, () => crypto.randomUUID());
          if (!parts)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Playhead is outside the clip' });
          timeline.clips.splice(index, 1, ...parts);
          doc.timeline = clampTimeline(timeline);
          return doc;
        },
        'Split clip',
      ),
    ),
  removeClip: protectedProcedure
    .input(z.object({ id: z.string(), clipId: z.string(), mode: z.enum(['lift', 'extract']) }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          if (doc.timeline)
            doc.timeline.clips = removeClip(doc.timeline.clips, input.clipId, input.mode);
          return doc;
        },
        input.mode === 'lift' ? 'Lift clip' : 'Extract clip',
      ),
    ),
  setKeyframe: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        clipId: z.string(),
        property: z.enum([
          'opacity',
          'positionX',
          'positionY',
          'styleOpacity',
          'maskX',
          'maskY',
          'filterAmount',
        ]),
        timeSec: z.number().min(0),
        value: z.number().finite(),
        interpolation: z.enum(['hold', 'linear']).default('linear'),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const clip = doc.timeline?.clips.find((c) => c.id === input.clipId);
          if (!clip) throw new TRPCError({ code: 'NOT_FOUND', message: 'Clip not found' });
          clip.keyframes = clip.keyframes.filter(
            (k) => !(k.property === input.property && Math.abs(k.timeSec - input.timeSec) < 1e-6),
          );
          clip.keyframes.push({
            id: crypto.randomUUID(),
            property: input.property,
            timeSec: input.timeSec,
            value: input.value,
            interpolation: input.interpolation,
          });
          if (doc.timeline) doc.timeline = clampTimeline(doc.timeline);
          return doc;
        },
        'Set keyframe',
      ),
    ),
  deleteKeyframe: protectedProcedure
    .input(z.object({ id: z.string(), clipId: z.string(), keyframeId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const clip = doc.timeline?.clips.find((c) => c.id === input.clipId);
          if (clip) clip.keyframes = clip.keyframes.filter((k) => k.id !== input.keyframeId);
          return doc;
        },
        'Delete keyframe',
      ),
    ),
  keyframeNav: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        clipId: z.string(),
        timeSec: z.number().min(0),
        direction: z.union([z.literal(1), z.literal(-1)]),
      }),
    )
    .query(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const clip = doc.timeline?.clips.find((c) => c.id === input.clipId);
      if (!clip) throw new TRPCError({ code: 'NOT_FOUND', message: 'Clip not found' });
      return { timeSec: adjacentKeyframeTime(clip, input.timeSec, input.direction) };
    }),
  setAudioTrack: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().max(200).default('Audio'),
        volume: z.number().min(0).max(2).default(1),
        fadeInSec: z.number().min(0).max(60).default(0),
        fadeOutSec: z.number().min(0).max(60).default(0),
        muted: z.boolean().default(false),
        dataBase64: z
          .string()
          .max(48 * 1024 * 1024)
          .optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const timeline = doc.timeline ?? structuredClone(DEFAULT_TIMELINE);
          timeline.audio = {
            name: input.name,
            volume: input.volume,
            fadeInSec: input.fadeInSec,
            fadeOutSec: input.fadeOutSec,
            muted: input.muted,
            ...(input.dataBase64
              ? { dataBase64: input.dataBase64 }
              : timeline.audio?.dataBase64
                ? { dataBase64: timeline.audio.dataBase64 }
                : {}),
          };
          doc.timeline = clampTimeline(timeline);
          return doc;
        },
        'Audio track',
      ),
    ),
  exportGif: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        dither: z.boolean().default(true),
        width: z.number().int().min(1).max(16384).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const timeline = clampTimeline(doc.timeline ?? structuredClone(DEFAULT_TIMELINE));
      const gif = await exportAnimatedGif(doc, timeline, input);
      return { gifBase64: gif.toString('base64'), bytes: gif.length };
    }),
  exportVideo: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        format: z.enum(['mp4', 'webm']).default('mp4'),
        fps: z.number().min(1).max(60).optional(),
        width: z.number().int().min(2).max(16384).optional(),
        range: z.object({ startSec: z.number().min(0), endSec: z.number().positive() }).optional(),
        alpha: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const timeline = clampTimeline(doc.timeline ?? structuredClone(DEFAULT_TIMELINE));
      const video = await exportTimelineVideo(doc, timeline, input);
      return { videoBase64: video.toString('base64'), bytes: video.length, format: input.format };
    }),
  normalMapLayer: protectedProcedure
    .input(layerInput.extend({ strength: z.number().min(0.1).max(10).default(2) }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        async (doc) => {
          const layer = layerOf(doc, input.layerId);
          doc.layers.push({
            id: crypto.randomUUID(),
            name: `${layer.name} normal map`,
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            pngBase64: await normalMapFromLayer(doc, layer, input.strength),
          });
          return doc;
        },
        'Generate normal map',
      ),
    ),
  heightfieldObj: protectedProcedure
    .input(
      layerInput.extend({
        depth: z.number().min(0.01).max(100).default(1),
        step: z.number().int().min(1).max(1024).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const layer = layerOf(doc, input.layerId);
      return { obj: await heightfieldObj(doc, layer, input) };
    }),
  defineVariable: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(100),
        kind: z.enum(['visibility', 'text', 'pixel']),
        layerId: z.string(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          layerOf(doc, input.layerId);
          doc.variables = [
            ...(doc.variables ?? []).filter((v) => v.name !== input.name),
            { id: crypto.randomUUID(), name: input.name, kind: input.kind, layerId: input.layerId },
          ];
          return doc;
        },
        'Define variable',
      ),
    ),
  deleteVariable: protectedProcedure
    .input(z.object({ id: z.string(), variableId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          doc.variables = (doc.variables ?? []).filter((v) => v.id !== input.variableId);
          return doc;
        },
        'Delete variable',
      ),
    ),
  importDataSets: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        csv: z.string().max(4 * 1024 * 1024),
        replace: z.boolean().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const parsed = parseDataSetCsv(input.csv);
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        (d) => {
          const sets = parsed.rows.map((row) => ({ ...row, id: crypto.randomUUID() }));
          d.dataSets = input.replace ? sets : [...(d.dataSets ?? []), ...sets];
          return d;
        },
        'Import data sets',
      );
      return {
        doc,
        variables: parsed.variables,
        issues: validateDataSets(doc.variables ?? [], doc.dataSets ?? []),
      };
    }),
  applyDataSet: protectedProcedure
    .input(z.object({ id: z.string(), dataSetId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      let report: { applied: string[]; skipped: string[] } = { applied: [], skipped: [] };
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        async (d) => {
          const set = (d.dataSets ?? []).find((s) => s.id === input.dataSetId);
          if (!set) throw new TRPCError({ code: 'NOT_FOUND', message: 'Data set not found' });
          const result = await applyDataSet(d, d.variables ?? [], set);
          report = { applied: result.applied, skipped: result.skipped };
          return result.doc;
        },
        'Apply data set',
      );
      return { doc, ...report };
    }),
  exportDataSets: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    const files = [];
    for (const set of doc.dataSets ?? []) {
      const { doc: applied } = await applyDataSet(doc, doc.variables ?? [], set);
      const raw = await compositeRaw(applied);
      const { default: sharp } = await import('sharp');
      const png = await sharp(raw.data, {
        raw: { width: raw.width, height: raw.height, channels: 4 },
      })
        .png()
        .toBuffer();
      files.push({
        name: `${set.name.replace(/[^\w-]+/g, '_')}.png`,
        pngBase64: png.toString('base64'),
      });
    }
    return { files };
  }),
  // --- Slice 11: actions / batch / scripts / plugins (§21) ---
  automationState: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return { automation: normalizeAutomationState(doc.automation), sampleSets: sampleActionSets() };
  }),
  saveAutomation: protectedProcedure
    .input(z.object({ id: z.string(), automation: z.unknown() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          doc.automation = normalizeAutomationState(input.automation as never);
          return doc;
        },
        'Save automation',
      ),
    ),
  playAction: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        actionId: z.string().max(200),
        mode: z.enum(['accelerated', 'step-by-step', 'pause']).optional(),
        pauseMs: z.number().int().min(0).max(60000).optional(),
        confirmStops: z.boolean().optional(),
        useSampleSets: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      let report = {
        log: [] as string[],
        warnings: [] as string[],
        stoppedAt: undefined as string | undefined,
      };
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        async (d) => {
          const sets = [
            ...normalizeAutomationState(d.automation).actionSets,
            ...(input.useSampleSets ? sampleActionSets() : []),
          ];
          const result = await playAction(d, sets, input.actionId, input);
          report = { log: result.log, warnings: result.warnings, stoppedAt: result.stoppedAt };
          return result.doc;
        },
        `Play action ${input.actionId}`,
      );
      return { doc, ...report };
    }),
  exportActionSet: protectedProcedure
    .input(z.object({ id: z.string(), setId: z.string().max(200) }))
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const set =
        normalizeAutomationState(doc.automation).actionSets.find((s) => s.id === input.setId) ??
        sampleActionSets().find((s) => s.id === input.setId);
      if (!set) throw new TRPCError({ code: 'NOT_FOUND', message: 'Action set not found' });
      return {
        name: `${set.name.replace(/[^\w-]+/g, '_')}.atn`,
        content: exportActionSetFile(set),
      };
    }),
  importActionSet: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        content: z.string().max(4 * 1024 * 1024),
        replace: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const sets = importActionSetFile(input.content);
          const state = normalizeAutomationState(doc.automation);
          doc.automation = {
            ...state,
            actionSets: input.replace ? sets : [...state.actionSets, ...sets],
          };
          return doc;
        },
        'Import action set',
      ),
    ),
  batchProcess: protectedProcedure
    .input(
      z.object({
        ids: z.array(z.string()).min(1).max(50),
        actionId: z.string().max(200).optional(),
        useSampleSets: z.boolean().optional(),
        formats: z
          .array(
            z.object({
              format: z.enum(['jpeg', 'psd', 'tiff', 'png', 'webp']),
              quality: z.number().int().min(1).max(100).optional(),
              resizeToFit: z
                .object({
                  width: z.number().int().min(1).max(16384),
                  height: z.number().int().min(1).max(16384),
                })
                .optional(),
              convertToSrgb: z.boolean().optional(),
            }),
          )
          .min(1)
          .max(5),
        nameTemplate: z.string().max(200).optional(),
        startSerial: z.number().int().min(0).max(100000).optional(),
        copyright: z.string().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const docs = [];
      for (const id of input.ids) docs.push(await load(ctx.session.user.id, id));
      const sets = [
        ...normalizeAutomationState(docs[0]?.automation).actionSets,
        ...(input.useSampleSets ? sampleActionSets() : []),
      ];
      return imageProcessor(docs, sets, {
        formats: input.formats,
        naming: { template: input.nameTemplate ?? '{name}', startSerial: input.startSerial },
        copyright: input.copyright,
        actionId: input.actionId,
      });
    }),
  runDroplet: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        dropletId: z.string().max(200),
        ids: z.array(z.string()).min(1).max(50),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const owner = await load(ctx.session.user.id, input.id);
      const state = normalizeAutomationState(owner.automation);
      const droplet = state.droplets.find((d) => d.id === input.dropletId);
      if (!droplet) throw new TRPCError({ code: 'NOT_FOUND', message: 'Droplet not found' });
      const docs = [];
      for (const id of input.ids) docs.push(await load(ctx.session.user.id, id));
      return imageProcessor(docs, [...state.actionSets, ...sampleActionSets()], {
        ...droplet.processor,
        actionId: droplet.actionId ?? droplet.processor.actionId,
      });
    }),
  runScript: protectedProcedure
    .input(z.object({ id: z.string(), script: z.string().max(100000) }))
    .mutation(async ({ ctx, input }) => {
      let report = { log: [] as string[], operations: [] as string[] };
      const workspace = await loadWorkspaceState(ctx.session.user.id).catch(() => null);
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        async (d) => {
          const result = await runImageScript(d, input.script, {
            fonts: listFonts().map((f) => f.family),
            preferences: workspace
              ? (workspace.preferences as unknown as Record<string, unknown>)
              : {},
          });
          report = { log: result.log, operations: result.operations };
          return result.doc;
        },
        'Run script',
      );
      return { doc, ...report };
    }),
  triggerScriptEvent: protectedProcedure
    .input(z.object({ id: z.string(), event: z.string().max(60) }))
    .mutation(async ({ ctx, input }) => {
      const ran: string[] = [];
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        async (d) => {
          const state = normalizeAutomationState(d.automation);
          let current = d;
          for (const binding of bindingsForEvent(state.scriptEvents, input.event)) {
            if (binding.actionId) {
              current = (
                await playAction(
                  current,
                  [...state.actionSets, ...sampleActionSets()],
                  binding.actionId,
                  {
                    confirmStops: true,
                  },
                )
              ).doc;
              ran.push(`action:${binding.actionId}`);
            }
            if (binding.script) {
              current = (await runImageScript(current, binding.script)).doc;
              ran.push(`script:${binding.id}`);
            }
          }
          return current;
        },
        `Script event ${input.event}`,
      );
      return { doc, ran };
    }),
  registerPlugin: protectedProcedure
    .input(z.object({ id: z.string(), manifest: z.unknown() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const { plugin, errors } = validatePluginManifest(input.manifest);
          if (!plugin) throw new TRPCError({ code: 'BAD_REQUEST', message: errors.join('; ') });
          const state = normalizeAutomationState(doc.automation);
          doc.automation = {
            ...state,
            plugins: [...state.plugins.filter((p) => p.id !== plugin.id), plugin],
          };
          return doc;
        },
        'Register plugin',
      ),
    ),
  runPlugin: protectedProcedure
    .input(z.object({ id: z.string(), pluginId: z.string().max(200) }))
    .mutation(async ({ ctx, input }) => {
      let report = {
        log: [] as string[],
        ok: true,
        error: undefined as string | undefined,
        exportFormat: undefined as string | undefined,
      };
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        async (d) => {
          const plugin = normalizeAutomationState(d.automation).plugins.find(
            (p) => p.id === input.pluginId,
          );
          if (!plugin) throw new TRPCError({ code: 'NOT_FOUND', message: 'Plugin not found' });
          const result = await runPlugin(d, plugin);
          report = {
            log: result.log,
            ok: result.ok,
            error: result.error,
            exportFormat: result.exportFormat,
          };
          return result.doc;
        },
        `Run plugin ${input.pluginId}`,
      );
      return { doc, ...report };
    }),
  contactSheet: protectedProcedure
    .input(
      z.object({
        ids: z.array(z.string()).min(1).max(100),
        columns: z.number().int().min(1).max(12).optional(),
        labels: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const docs = [];
      for (const id of input.ids) docs.push(await load(ctx.session.user.id, id));
      const png = await contactSheet(docs, input);
      return { name: 'contact-sheet.png', pngBase64: png.toString('base64') };
    }),
  picturePackage: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        sizes: z
          .array(
            z.object({
              width: z.number().int().min(10).max(2000),
              height: z.number().int().min(10).max(2000),
              count: z.number().int().min(1).max(24),
            }),
          )
          .min(1)
          .max(8),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const png = await picturePackage(doc, input.sizes);
      return { name: 'picture-package.png', pngBase64: png.toString('base64') };
    }),
  pdfPresentation: protectedProcedure
    .input(z.object({ ids: z.array(z.string()).min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      const docs = [];
      for (const id of input.ids) docs.push(await load(ctx.session.user.id, id));
      const pdf = await pdfPresentation(docs);
      return { name: 'presentation.pdf', dataBase64: pdf.toString('base64') };
    }),
  // --- Slice 12: workspace, preferences, performance (§22/§23/§25) ---
  workspaceState: protectedProcedure.query(async ({ ctx }) => {
    const state = await loadWorkspaceState(ctx.session.user.id);
    return {
      state,
      workspaces: allWorkspaces(state),
      active: activeWorkspace(state),
      panels: IMAGE_PANELS,
      menus: IMAGE_MENUS,
      shortcutConflicts: shortcutConflicts(state.shortcutSet.bindings),
      preferenceDiffs: preferenceDiffs(state.preferences),
    };
  }),
  setActiveWorkspace: protectedProcedure
    .input(z.object({ workspaceId: z.string().max(80) }))
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      if (!allWorkspaces(state).some((w) => w.id === input.workspaceId)) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Workspace not found' });
      }
      return saveWorkspaceState(ctx.session.user.id, {
        ...state,
        activeWorkspaceId: input.workspaceId,
      });
    }),
  saveWorkspace: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(80),
        panels: z.array(z.string().max(60)).max(60),
        iconicPanels: z.array(z.string().max(60)).max(60).optional(),
        optionsBar: z.boolean().optional(),
        toolbar: z.enum(['single', 'double', 'simplified']).optional(),
        shortcut: z.string().max(40).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      return saveWorkspaceState(ctx.session.user.id, saveCustomWorkspace(state, input));
    }),
  deleteWorkspace: protectedProcedure
    .input(z.object({ workspaceId: z.string().max(80) }))
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      return saveWorkspaceState(
        ctx.session.user.id,
        deleteCustomWorkspace(state, input.workspaceId),
      );
    }),
  resetWorkspace: protectedProcedure
    .input(z.object({ workspaceId: z.string().max(80) }))
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      return saveWorkspaceState(ctx.session.user.id, resetWorkspace(state, input.workspaceId));
    }),
  toggleWorkspacePanel: protectedProcedure
    .input(z.object({ workspaceId: z.string().max(80), panelId: z.string().max(60) }))
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      if (state.locked) throw new TRPCError({ code: 'FORBIDDEN', message: 'Workspace is locked' });
      return saveWorkspaceState(
        ctx.session.user.id,
        toggleWorkspacePanel(state, input.workspaceId, input.panelId),
      );
    }),
  setWorkspaceFlags: protectedProcedure
    .input(
      z.object({
        locked: z.boolean().optional(),
        presentationMode: z.boolean().optional(),
        touchWorkspace: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      return saveWorkspaceState(ctx.session.user.id, { ...state, ...input });
    }),
  saveMenuCustomisation: protectedProcedure
    .input(
      z.object({
        hidden: z.array(z.string().max(120)).max(200),
        colours: z.record(z.string().max(120), z.string().max(20)),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      return saveWorkspaceState(ctx.session.user.id, {
        ...state,
        menuCustomisation: normalizeMenuCustomisation(input),
      });
    }),
  saveShortcutSet: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(80),
        bindings: z.record(z.string().max(80), z.string().max(40)),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      const saved = await saveWorkspaceState(ctx.session.user.id, {
        ...state,
        shortcutSet: input,
      });
      return { state: saved, conflicts: shortcutConflicts(saved.shortcutSet.bindings) };
    }),
  exportShortcutSet: protectedProcedure.mutation(async ({ ctx }) => {
    const state = await loadWorkspaceState(ctx.session.user.id);
    const { kys, summary } = exportShortcutSet(state.shortcutSet);
    return {
      name: `${state.shortcutSet.name.replace(/[^\w-]+/g, '_')}.kys`,
      kys,
      summary,
      conflicts: shortcutConflicts(state.shortcutSet.bindings),
    };
  }),
  importShortcutSet: protectedProcedure
    .input(z.object({ content: z.string().max(1024 * 1024) }))
    .mutation(async ({ ctx, input }) => {
      let shortcutSet: ReturnType<typeof importShortcutSet>;
      try {
        shortcutSet = importShortcutSet(input.content);
      } catch {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Not a shortcut set file' });
      }
      const state = await loadWorkspaceState(ctx.session.user.id);
      const saved = await saveWorkspaceState(ctx.session.user.id, { ...state, shortcutSet });
      return { state: saved, conflicts: shortcutConflicts(saved.shortcutSet.bindings) };
    }),
  preferences: protectedProcedure.query(async ({ ctx }) => {
    const state = await loadWorkspaceState(ctx.session.user.id);
    return { preferences: state.preferences, diffs: preferenceDiffs(state.preferences) };
  }),
  savePreferences: protectedProcedure
    .input(z.object({ preferences: z.unknown() }))
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      const merged = normalizePreferences({
        ...state.preferences,
        ...(input.preferences as Record<string, unknown>),
      });
      const saved = await saveWorkspaceState(ctx.session.user.id, {
        ...state,
        preferences: merged,
      });
      return { preferences: saved.preferences, diffs: preferenceDiffs(saved.preferences) };
    }),
  resetPreferences: protectedProcedure
    .input(z.object({ category: z.string().max(40).optional() }))
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      const saved = await saveWorkspaceState(ctx.session.user.id, {
        ...state,
        preferences: resetPreferences(state.preferences, input.category),
      });
      return { preferences: saved.preferences, diffs: preferenceDiffs(saved.preferences) };
    }),
  performanceReadout: protectedProcedure
    .input(z.object({ id: z.string().optional() }))
    .query(async ({ ctx, input }) => {
      const doc = input.id ? await load(ctx.session.user.id, input.id) : null;
      return performanceReadout(
        ctx.session.user.id,
        doc ? { width: doc.width, height: doc.height, layerCount: doc.layers.length } : null,
      );
    }),
  homeScreen: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }))
    .query(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      let docs: {
        id: string;
        name: string;
        width: number;
        height: number;
        updatedAt: string;
        layerCount: number;
      }[] = [];
      try {
        const files = await readdir(dirFor(ctx.session.user.id));
        docs = await Promise.all(
          files
            .filter(
              (f) => f.endsWith('.json') && !f.endsWith('.history.json') && !f.startsWith('_'),
            )
            .map(async (f) => {
              const doc = JSON.parse(
                await readFile(join(dirFor(ctx.session.user.id), f), 'utf8'),
              ) as ImageDocument;
              return {
                id: doc.id,
                name: doc.name,
                width: doc.width,
                height: doc.height,
                updatedAt: doc.updatedAt,
                layerCount: doc.layers.length,
              };
            }),
        );
      } catch {
        docs = [];
      }
      return {
        recent: homeRecent(
          docs,
          Number(state.preferences.workspace.recentFileListCount),
          input.query ?? '',
        ),
        tutorials: HOME_TUTORIALS,
        workspaces: BUILTIN_WORKSPACES.map((w) => ({ id: w.id, name: w.name })),
      };
    }),
  convertUnits: protectedProcedure
    .input(
      z.object({
        value: z.number(),
        from: z.enum(['pixels', 'inches', 'cm', 'mm', 'points', 'picas', 'percent']),
        to: z.enum(['pixels', 'inches', 'cm', 'mm', 'points', 'picas', 'percent']),
        resolutionPpi: z.number().min(1).max(2400).optional(),
        documentPx: z.number().min(1).max(100000).optional(),
      }),
    )
    .query(({ input }) => ({
      value: convertUnit(input.value, input.from, input.to, input.resolutionPpi, input.documentPx),
    })),
  rulerTicks: protectedProcedure
    .input(
      z.object({
        lengthPx: z.number().min(1).max(100000),
        unit: z.enum(['pixels', 'inches', 'cm', 'mm', 'points', 'picas', 'percent']),
        resolutionPpi: z.number().min(1).max(2400).optional(),
      }),
    )
    .query(({ input }) => ({ ticks: rulerTicks(input.lengthPx, input.unit, input.resolutionPpi) })),
  simulateColourVision: protectedProcedure
    .input(
      z.object({
        r: z.number().int().min(0).max(255),
        g: z.number().int().min(0).max(255),
        b: z.number().int().min(0).max(255),
        vision: z.enum(['protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia']),
      }),
    )
    .query(({ input }) => simulateColourVision(input, input.vision)),
  // --- Slice 13: collaboration, cloud & sharing (§24) ---
  collaborationState: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const { access, state } = await collabFor(ctx.session.user, input.id);
    return {
      state: publicCollaborationState(state),
      role: access.role,
      permissions: rolePermissions(access.role),
      comments: commentSummary(state),
      presence: activePresence(state),
      lock: lockStatus(state),
      sync: syncStatus({
        localUpdatedAt: access.doc.updatedAt,
        cloudUpdatedAt: state.updatedAt,
        lastSyncedAt: state.sync.lastSyncedAt,
        queuedOps: state.sync.queuedOps.length,
        offline: state.sync.offline,
      }),
    };
  }),
  inviteToEdit: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        email: z.string().min(3).max(200),
        role: z.enum(['viewer', 'commenter', 'editor']),
        expiresDays: z.number().int().min(1).max(365).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id);
      requireSharePermission(access.role);
      try {
        const next = upsertInvite(state, {
          id: crypto.randomUUID(),
          email: input.email,
          role: input.role,
          expiresDays: input.expiresDays,
        });
        return publicCollaborationState(await saveCollaborationState(next));
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  respondToInvite: protectedProcedure
    .input(z.object({ id: z.string(), accept: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const state = await loadCollaborationState(input.id);
      const email = ctx.session.user.email?.toLowerCase();
      const invite = state?.invites.find((i) => i.email === email && i.status === 'pending');
      if (!state || !invite || inviteExpired(invite)) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'No pending invite for your account' });
      }
      const next = setInviteStatus(state, invite.id, input.accept ? 'accepted' : 'declined', {
        id: ctx.session.user.id,
        name: ctx.session.user.name,
      });
      const saved = await saveCollaborationState(next);
      return {
        state: publicCollaborationState(saved),
        role: effectiveRole(saved, { id: ctx.session.user.id, email }),
      };
    }),
  revokeInvite: protectedProcedure
    .input(z.object({ id: z.string(), inviteId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id);
      requireSharePermission(access.role);
      return publicCollaborationState(
        await saveCollaborationState(setInviteStatus(state, input.inviteId, 'revoked', null)),
      );
    }),
  createShareLink: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        role: z.enum(['viewer', 'commenter']),
        label: z.string().max(100).optional(),
        allowGuestComment: z.boolean().optional(),
        expiresDays: z.number().int().min(1).max(365).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id);
      requireSharePermission(access.role);
      const { token, tokenHash } = generateShareToken();
      const linkId = crypto.randomUUID();
      const saved = await saveCollaborationState(
        addShareLink(state, {
          id: linkId,
          tokenHash,
          role: input.role,
          label: input.label,
          allowGuestComment: input.allowGuestComment,
          expiresDays: input.expiresDays,
        }),
      );
      // The bearer token is returned exactly once; only its hash is stored.
      return { token, link: publicCollaborationState(saved).links.find((l) => l.id === linkId) };
    }),
  revokeShareLink: protectedProcedure
    .input(z.object({ id: z.string(), linkId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id);
      requireSharePermission(access.role);
      const next = {
        ...state,
        links: state.links.map((l) =>
          l.id === input.linkId ? { ...l, revokedAt: new Date().toISOString() } : l,
        ),
      };
      return publicCollaborationState(await saveCollaborationState(next));
    }),
  redeemShareLink: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        token: z.string().min(10).max(200),
        displayName: z.string().max(100).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const state = await loadCollaborationState(input.id);
      const link = state ? redeemableLink(state, hashShareToken(input.token)) : null;
      if (!state || !link) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Share link is invalid, expired or revoked',
        });
      }
      const user = ctx.session.user;
      if (user.id === state.ownerId) return { role: 'owner' as const, documentId: input.id };
      const role = link.role === 'commenter' || link.allowGuestComment ? 'commenter' : 'viewer';
      let next = upsertInvite(state, {
        id: crypto.randomUUID(),
        email: user.email,
        role,
      });
      const invite = next.invites.find((i) => i.email === user.email.toLowerCase())!;
      next = setInviteStatus(next, invite.id, 'accepted', {
        id: user.id,
        name: input.displayName ?? user.name,
      });
      next = {
        ...next,
        links: next.links.map((l) =>
          l.id === link.id ? { ...l, redeemCount: l.redeemCount + 1 } : l,
        ),
      };
      await saveCollaborationState(next);
      return { role, documentId: input.id };
    }),
  sharedWithMe: protectedProcedure.query(async ({ ctx }) => {
    const user = ctx.session.user;
    const out = [];
    for (const state of await listCollaborationStates()) {
      if (state.ownerId === user.id) continue;
      const invite = state.invites.find((i) => i.email === user.email.toLowerCase());
      const role = effectiveRole(state, { id: user.id, email: user.email });
      if (!invite && !role) continue;
      const doc = await readDocFile(state.ownerId, state.documentId);
      out.push({
        documentId: state.documentId,
        name: doc?.name ?? 'Shared document',
        ownerId: state.ownerId,
        ownerEmail: state.ownerEmail,
        role: role ?? invite!.role,
        status: invite?.status ?? 'accepted',
        updatedAt: doc?.updatedAt ?? state.updatedAt,
        unresolvedComments: commentSummary(state).unresolved,
      });
    }
    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }),
  addComment: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        x: z.number().min(0).max(1),
        y: z.number().min(0).max(1),
        layerId: z.string().nullable().optional(),
        body: z.string().min(1).max(4000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id);
      if (!rolePermissions(access.role).comment) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Your role does not allow commenting' });
      }
      const next = addComment(state, {
        id: crypto.randomUUID(),
        authorId: ctx.session.user.id,
        authorName: ctx.session.user.name,
        x: input.x,
        y: input.y,
        layerId: input.layerId ?? null,
        body: input.body,
      });
      const saved = await saveCollaborationState(next);
      return { comment: saved.comments[saved.comments.length - 1], summary: commentSummary(saved) };
    }),
  replyComment: protectedProcedure
    .input(z.object({ id: z.string(), commentId: z.string(), body: z.string().min(1).max(4000) }))
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id);
      if (!rolePermissions(access.role).comment) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Your role does not allow commenting' });
      }
      if (!state.comments.some((c) => c.id === input.commentId)) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Comment not found' });
      }
      const saved = await saveCollaborationState(
        replyToComment(state, input.commentId, {
          id: crypto.randomUUID(),
          authorId: ctx.session.user.id,
          authorName: ctx.session.user.name,
          body: input.body,
        }),
      );
      return { summary: commentSummary(saved) };
    }),
  resolveComment: protectedProcedure
    .input(z.object({ id: z.string(), commentId: z.string(), resolved: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id);
      const comment = state.comments.find((c) => c.id === input.commentId);
      if (!comment) throw new TRPCError({ code: 'NOT_FOUND', message: 'Comment not found' });
      if (
        comment.authorId !== ctx.session.user.id &&
        !rolePermissions(access.role).resolveAnyComment
      ) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Only the author or an editor can resolve this comment',
        });
      }
      const saved = await saveCollaborationState(
        setCommentResolved(state, input.commentId, input.resolved, ctx.session.user.id),
      );
      return { summary: commentSummary(saved) };
    }),
  deleteComment: protectedProcedure
    .input(z.object({ id: z.string(), commentId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id);
      const comment = state.comments.find((c) => c.id === input.commentId);
      if (!comment) throw new TRPCError({ code: 'NOT_FOUND', message: 'Comment not found' });
      if (
        comment.authorId !== ctx.session.user.id &&
        !rolePermissions(access.role).resolveAnyComment
      ) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Only the author or an editor can delete this comment',
        });
      }
      const saved = await saveCollaborationState({
        ...state,
        comments: state.comments.filter((c) => c.id !== input.commentId),
      });
      return { summary: commentSummary(saved) };
    }),
  presenceHeartbeat: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        cursor: z
          .object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) })
          .nullable()
          .optional(),
        selectionLabel: z.string().max(200).nullable().optional(),
        layerId: z.string().nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { state } = await collabFor(ctx.session.user, input.id);
      const saved = await saveCollaborationState(
        upsertPresence(state, {
          userId: ctx.session.user.id,
          name: ctx.session.user.name,
          cursor: input.cursor ?? null,
          selectionLabel: input.selectionLabel ?? null,
          layerId: input.layerId ?? null,
        }),
      );
      return { presence: activePresence(saved), lock: lockStatus(saved) };
    }),
  acquireEditLock: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const { state } = await collabFor(ctx.session.user, input.id, true);
    const result = acquireLock(state, { id: ctx.session.user.id, name: ctx.session.user.name });
    if (result.acquired) await saveCollaborationState(result.state);
    return { acquired: result.acquired, lock: result.heldBy };
  }),
  releaseEditLock: protectedProcedure
    .input(z.object({ id: z.string(), force: z.boolean().optional() }))
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id);
      const force = input.force === true && access.role === 'owner';
      const saved = await saveCollaborationState(releaseLock(state, ctx.session.user.id, force));
      return { lock: lockStatus(saved) };
    }),
  cloudDocument: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const { access, state } = await collabFor(ctx.session.user, input.id);
    return {
      documentId: input.id,
      name: access.doc.name,
      role: access.role,
      ownerId: access.ownerId,
      updatedAt: access.doc.updatedAt,
      versions: [...state.versions].reverse(),
      sync: syncStatus({
        localUpdatedAt: access.doc.updatedAt,
        cloudUpdatedAt: state.updatedAt,
        lastSyncedAt: state.sync.lastSyncedAt,
        queuedOps: state.sync.queuedOps.length,
        offline: state.sync.offline,
      }),
      queuedOps: state.sync.queuedOps,
      offline: state.sync.offline,
      lastSyncedAt: state.sync.lastSyncedAt,
    };
  }),
  saveCloudVersion: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        label: z.string().max(120).optional(),
        note: z.string().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id, true);
      const versionId = crypto.randomUUID();
      const sizeBytes = await saveVersionSnapshot(input.id, versionId, access.doc);
      const entry = {
        id: versionId,
        label: input.label?.trim() || `Version ${state.versions.length + 1}`,
        note: input.note ?? '',
        authorId: ctx.session.user.id,
        authorName: ctx.session.user.name,
        createdAt: new Date().toISOString(),
        checksum: contentChecksum(JSON.stringify(access.doc)),
        sizeBytes,
        layerCount: access.doc.layers.length,
        width: access.doc.width,
        height: access.doc.height,
      };
      const next = addVersionEntry(state, entry);
      const kept = new Set(next.versions.map((v) => v.id));
      for (const old of state.versions) {
        if (!kept.has(old.id)) await deleteVersionSnapshot(input.id, old.id);
      }
      await saveCollaborationState(next);
      return { version: entry, versions: [...next.versions].reverse() };
    }),
  restoreCloudVersion: protectedProcedure
    .input(z.object({ id: z.string(), versionId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { state } = await collabFor(ctx.session.user, input.id, true);
      if (!state.versions.some((v) => v.id === input.versionId)) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Version not found' });
      }
      const snapshot = await loadVersionSnapshot(input.id, input.versionId);
      if (!snapshot)
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Version snapshot missing' });
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        (current) => ({ ...structuredClone(snapshot), id: current.id }),
        'Restore cloud version',
      );
      return { doc, versionId: input.versionId };
    }),
  deleteCloudVersion: protectedProcedure
    .input(z.object({ id: z.string(), versionId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { state } = await collabFor(ctx.session.user, input.id, true);
      await deleteVersionSnapshot(input.id, input.versionId);
      const saved = await saveCollaborationState({
        ...state,
        versions: state.versions.filter((v) => v.id !== input.versionId),
      });
      return { versions: [...saved.versions].reverse() };
    }),
  queueOfflineOperation: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        kind: z.string().min(1).max(80),
        label: z.string().min(1).max(200),
        target: z.string().max(120).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { state } = await collabFor(ctx.session.user, input.id);
      const saved = await saveCollaborationState(
        queueOfflineOp(state, {
          id: crypto.randomUUID(),
          kind: input.kind,
          label: input.label,
          target: input.target ?? null,
          queuedAt: new Date().toISOString(),
        }),
      );
      return { queuedOps: saved.sync.queuedOps, offline: saved.sync.offline };
    }),
  flushOfflineQueue: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const { state } = await collabFor(ctx.session.user, input.id);
    const { flushed, state: next } = flushOfflineQueue(state);
    const saved = await saveCollaborationState(next);
    return { flushed, lastSyncedAt: saved.sync.lastSyncedAt, queuedOps: saved.sync.queuedOps };
  }),
  setOfflineMode: protectedProcedure
    .input(z.object({ id: z.string(), offline: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const { state } = await collabFor(ctx.session.user, input.id);
      const saved = await saveCollaborationState({
        ...state,
        sync: { ...state.sync, offline: input.offline },
      });
      return { offline: saved.sync.offline, queuedOps: saved.sync.queuedOps };
    }),
  shareLibrary: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(120),
        kind: z.enum([
          'library',
          'presets',
          'swatches',
          'brushes',
          'gradients',
          'styles',
          'actions',
        ]),
        visibility: z.enum(['team', 'invite-only']),
        sharedWith: z
          .array(
            z.object({
              email: z.string().max(200),
              role: z.enum(['viewer', 'commenter', 'editor']),
            }),
          )
          .max(100),
        itemCount: z.number().int().min(0).max(100000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { state } = await collabFor(ctx.session.user, input.id, true);
      const saved = await saveCollaborationState(
        shareLibrary(state, {
          id: crypto.randomUUID(),
          name: input.name,
          kind: input.kind,
          ownerId: ctx.session.user.id,
          visibility: input.visibility,
          sharedWith: input.sharedWith,
          itemCount: input.itemCount,
        }),
      );
      return { libraries: saved.libraries };
    }),
  sharedLibraries: protectedProcedure.query(async ({ ctx }) => {
    const user = ctx.session.user;
    const libraries = [];
    for (const state of await listCollaborationStates()) {
      for (const library of state.libraries) {
        if (
          library.ownerId === user.id ||
          library.visibility === 'team' ||
          library.sharedWith.some((s) => s.email === user.email.toLowerCase())
        ) {
          libraries.push({ ...library, documentId: state.documentId });
        }
      }
    }
    return libraries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }),
  documentFonts: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const { access, state } = await collabFor(ctx.session.user, input.id);
    const used = documentFonts(access.doc.layers);
    const available = listFonts().map((f) => f.family);
    return {
      used,
      available,
      activated: state.activatedFonts,
      status: fontSyncStatus(used, available, state.activatedFonts),
    };
  }),
  activateFont: protectedProcedure
    .input(z.object({ id: z.string(), family: z.string().min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id, true);
      const available = listFonts().map((f) => f.family);
      const match = available.find((f) => f.toLowerCase() === input.family.toLowerCase());
      if (!match) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: `Font ${input.family} is not in the server font library`,
        });
      }
      const saved = await saveCollaborationState({
        ...state,
        activatedFonts: [...new Set([...state.activatedFonts, match])],
      });
      return {
        activated: saved.activatedFonts,
        status: fontSyncStatus(documentFonts(access.doc.layers), available, saved.activatedFonts),
      };
    }),
  searchStock: protectedProcedure
    .input(
      z.object({ query: z.string().max(200).optional(), category: z.string().max(80).optional() }),
    )
    .query(({ input }) => ({
      assets: searchStock(input.query ?? '', input.category),
      categories: [...new Set(STOCK_ASSETS.map((a) => a.category))],
    })),
  stockPreview: protectedProcedure
    .input(z.object({ assetId: z.string(), width: z.number().int().min(64).max(1200).optional() }))
    .query(async ({ input }) => {
      const asset = STOCK_ASSETS.find((a) => a.id === input.assetId);
      if (!asset) throw new TRPCError({ code: 'NOT_FOUND', message: 'Stock asset not found' });
      const png = await renderStockAsset(asset, { width: input.width ?? 640, watermark: true });
      return { asset, plan: stockWatermarkPlan(asset, false), pngBase64: png.toString('base64') };
    }),
  placeStock: protectedProcedure
    .input(z.object({ id: z.string(), assetId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const asset = STOCK_ASSETS.find((a) => a.id === input.assetId);
      if (!asset) throw new TRPCError({ code: 'NOT_FOUND', message: 'Stock asset not found' });
      const { state } = await collabFor(ctx.session.user, input.id, true);
      const licensed = state.licenses.some((l) => l.assetId === asset.id);
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        async (current) => {
          const png = await renderStockAsset(asset, {
            width: current.width,
            height: current.height,
            watermark: !licensed,
          });
          current.layers.push({
            id: crypto.randomUUID(),
            name: asset.title,
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            pngBase64: png.toString('base64'),
            stock: { assetId: asset.id, licensed },
          });
          return current;
        },
        `Place stock ${asset.title}`,
      );
      return { doc, plan: stockWatermarkPlan(asset, licensed) };
    }),
  licenseStock: protectedProcedure
    .input(z.object({ id: z.string(), assetId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const asset = STOCK_ASSETS.find((a) => a.id === input.assetId);
      if (!asset) throw new TRPCError({ code: 'NOT_FOUND', message: 'Stock asset not found' });
      const { state } = await collabFor(ctx.session.user, input.id, true);
      const saved = await saveCollaborationState(
        licenseStockAsset(state, {
          id: crypto.randomUUID(),
          assetId: asset.id,
          licensedBy: ctx.session.user.id,
          terms: asset.license,
        }),
      );
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        async (current) => {
          for (const layer of current.layers) {
            if (layer.stock?.assetId === asset.id && !layer.stock.licensed) {
              const png = await renderStockAsset(asset, {
                width: current.width,
                height: current.height,
                watermark: false,
              });
              layer.pngBase64 = png.toString('base64');
              layer.stock = { assetId: asset.id, licensed: true };
            }
          }
          return current;
        },
        `License stock ${asset.title}`,
      );
      return { doc, licenses: saved.licenses, plan: stockWatermarkPlan(asset, true) };
    }),
  stockLicenseStatus: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const { access, state } = await collabFor(ctx.session.user, input.id);
    const placed = access.doc.layers
      .filter((l) => l.stock)
      .map((l) => {
        const asset = STOCK_ASSETS.find((a) => a.id === l.stock!.assetId);
        return {
          layerId: l.id,
          layerName: l.name,
          assetId: l.stock!.assetId,
          licensed: l.stock!.licensed,
          plan: asset ? stockWatermarkPlan(asset, l.stock!.licensed) : null,
        };
      });
    return { placed, licenses: state.licenses };
  }),
  teamWorkspace: protectedProcedure.query(async ({ ctx }) => {
    const states = await listCollaborationStates();
    return {
      summary: teamWorkspaceSummary(states, {
        id: ctx.session.user.id,
        email: ctx.session.user.email,
      }),
      documents: states
        .filter(
          (s) =>
            s.ownerId === ctx.session.user.id ||
            effectiveRole(s, { id: ctx.session.user.id, email: ctx.session.user.email }) !== null ||
            s.invites.some((i) => i.email === ctx.session.user.email.toLowerCase()),
        )
        .map((s) => ({
          documentId: s.documentId,
          ownerId: s.ownerId,
          role: effectiveRole(s, { id: ctx.session.user.id, email: ctx.session.user.email }),
          unresolvedComments: commentSummary(s).unresolved,
          presence: activePresence(s).length,
          libraries: s.libraries.length,
          updatedAt: s.updatedAt,
        })),
    };
  }),
  webCompanionStatus: protectedProcedure
    .input(z.object({ width: z.number().min(0).max(20000), touch: z.boolean().optional() }))
    .query(({ input }) => responsiveStatus(input.width, input.touch === true)),
  // --- Slice 14: accessibility, i18n & formats (§25/§26) ---
  accessibilityPrefs: protectedProcedure.query(({ ctx }) =>
    loadAccessibilityPrefs(ctx.session.user.id),
  ),
  saveAccessibilityPrefs: protectedProcedure
    .input(z.object({ prefs: z.record(z.string(), z.unknown()) }))
    .mutation(({ ctx, input }) => saveAccessibilityPrefs(ctx.session.user.id, input.prefs)),
  keyboardCommands: protectedProcedure
    .input(z.object({ locale: z.enum(['en', 'cs', 'sk']).optional() }).optional())
    .query(({ input }) => ({
      commands: KEYBOARD_COMMANDS.map((c) => ({
        id: c.id,
        keys: c.keys,
        group: c.group,
        label: c.label[input?.locale ?? 'en'],
      })),
    })),
  nextFocusRegion: protectedProcedure
    .input(z.object({ current: z.string().max(64), backwards: z.boolean().optional() }))
    .query(({ input }) => ({ region: nextFocusRegion(input.current, input.backwards) })),
  describeDocument: protectedProcedure
    .input(z.object({ id: z.string(), locale: z.enum(['en', 'cs', 'sk']).optional() }))
    .query(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const locale = input.locale ?? 'en';
      return {
        description: describeDocument(doc, locale),
        layers: doc.layers.map((layer) => ({
          id: layer.id,
          name: layer.name,
          description: describeLayer(layer, locale),
          altText: layer.altText ?? null,
        })),
        altText: doc.altText ?? null,
      };
    }),
  setAltText: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerId: z.string().optional(),
        altText: z.string().max(2000).nullable(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          if (input.layerId) {
            const layer = doc.layers.find((l) => l.id === input.layerId);
            if (!layer) throw new TRPCError({ code: 'NOT_FOUND', message: 'Layer not found' });
            layer.altText = input.altText;
          } else doc.altText = input.altText;
          return doc;
        },
        'Set alt text',
      ),
    ),
  announceLayer: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerId: z.string(),
        action: z.enum(['selected', 'added', 'deleted', 'renamed', 'visibility']),
        locale: z.enum(['en', 'cs', 'sk']).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const layer = doc.layers.find((l) => l.id === input.layerId);
      if (!layer) throw new TRPCError({ code: 'NOT_FOUND', message: 'Layer not found' });
      return { announcement: layerAnnouncement(input.action, layer, input.locale ?? 'en') };
    }),
  contrastCheck: protectedProcedure
    .input(z.object({ foreground: z.string().max(16), background: z.string().max(16) }))
    .query(({ input }) => {
      const fg = hexToRgb(input.foreground);
      const bg = hexToRgb(input.background);
      if (!fg || !bg) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Use #rrggbb colours' });
      return contrastGrade(contrastRatio(fg, bg));
    }),
  highContrastPalette: protectedProcedure.query(() => HIGH_CONTRAST_PALETTE),
  localeFormat: protectedProcedure
    .input(
      z.object({
        locale: z.enum(['en', 'cs', 'sk']),
        number: z.number().optional(),
        bytes: z.number().min(0).optional(),
        isoDate: z.string().max(64).optional(),
      }),
    )
    .query(({ input }) => ({
      number: input.number === undefined ? null : formatLocaleNumber(input.number, input.locale),
      bytes: input.bytes === undefined ? null : formatLocaleBytes(input.bytes, input.locale),
      date: input.isoDate ? formatLocaleDate(input.isoDate, input.locale) : null,
      diacriticsSample: DIACRITICS_SAMPLE,
    })),
  toolTooltip: protectedProcedure
    .input(z.object({ tool: z.string().max(64), locale: z.enum(['en', 'cs', 'sk']) }))
    .query(({ input }) => toolTooltip(input.tool, input.locale)),
  rtlPlan: protectedProcedure
    .input(z.object({ enabled: z.boolean() }))
    .query(({ input }) => rtlPlan(input.enabled)),
  formatCatalogue: protectedProcedure.query(() => ({ formats: FORMAT_REGISTRY })),
  detectFormat: protectedProcedure
    .input(z.object({ dataBase64: z.string().max(2_000_000) }))
    .query(({ input }) => ({
      format: detectFormat(new Uint8Array(Buffer.from(input.dataBase64, 'base64'))),
    })),
  exportFormat: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        format: z.enum(EXPORT_FORMATS),
        quality: z.number().int().min(1).max(100).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      return exportDocumentFormat(doc, input.format, input.quality ?? 90);
    }),
  importFormat: protectedProcedure
    .input(z.object({ name: z.string().min(1).max(255), dataBase64: z.string().max(64_000_000) }))
    .mutation(async ({ ctx, input }) => {
      let imported: Awaited<ReturnType<typeof importDocumentFormat>>;
      try {
        imported = await importDocumentFormat(input.name, Buffer.from(input.dataBase64, 'base64'));
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
      return { doc: await store(ctx.session.user.id, imported.doc), format: imported.format };
    }),
  fidelityReport: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return psdFidelityReport(doc);
  }),
  exportSwatches: protectedProcedure
    .input(
      z.object({
        format: z.enum(['aco', 'ase']),
        swatches: z
          .array(
            z.object({
              name: z.string().max(200),
              r: z.number().int().min(0).max(255),
              g: z.number().int().min(0).max(255),
              b: z.number().int().min(0).max(255),
            }),
          )
          .min(1)
          .max(1024),
      }),
    )
    .query(({ input }) => ({
      name: `swatches.${input.format}`,
      dataBase64: Buffer.from(
        input.format === 'aco' ? encodeAco(input.swatches) : encodeAse(input.swatches),
      ).toString('base64'),
    })),
  importSwatches: protectedProcedure
    .input(z.object({ format: z.enum(['aco', 'ase']), dataBase64: z.string().max(8_000_000) }))
    .query(({ input }) => {
      const bytes = new Uint8Array(Buffer.from(input.dataBase64, 'base64'));
      try {
        return { swatches: input.format === 'aco' ? decodeAco(bytes) : decodeAse(bytes) };
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  exportCubeLut: protectedProcedure
    .input(
      z.object({
        grade: z.enum(['identity', 'warm', 'cool', 'mono', 'contrast']),
        size: z.number().int().min(2).max(64).optional(),
      }),
    )
    .query(({ input }) => ({
      name: `${input.grade}.cube`,
      text: serializeCubeLut(generateCubeLut(input.size ?? 17, input.grade)),
    })),
  applyCubeLut: protectedProcedure
    .input(z.object({ id: z.string(), text: z.string().max(16_000_000) }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        async (doc) => {
          let lut: ReturnType<typeof parseCubeLut>;
          try {
            lut = parseCubeLut(input.text);
          } catch (e) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
          }
          doc.layers.push({
            id: crypto.randomUUID(),
            name: `LUT: ${lut.title}`,
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            pngBase64: await lutLayerPng(doc, lut),
          });
          return doc;
        },
        'Apply colour lookup',
      ),
    ),
  clipboardPlan: protectedProcedure
    .input(
      z.object({
        kind: z.enum(['copy', 'copy-merged', 'paste']),
        hasSelection: z.boolean().optional(),
      }),
    )
    .query(({ input }) => clipboardPlan(input.kind, input.hasSelection === true)),
  dropPlan: protectedProcedure
    .input(z.object({ fileNames: z.array(z.string().max(255)).max(64) }))
    .query(({ input }) => ({ plan: dropPlan(input.fileNames) })),
  copyLayerToDocument: protectedProcedure
    .input(z.object({ id: z.string(), layerId: z.string(), targetId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const source = await load(ctx.session.user.id, input.id);
      const layer = source.layers.find((l) => l.id === input.layerId);
      if (!layer) throw new TRPCError({ code: 'NOT_FOUND', message: 'Layer not found' });
      return mutate(
        ctx.session.user.id,
        input.targetId,
        (doc) => {
          doc.layers.push({ ...structuredClone(layer), id: crypto.randomUUID() });
          return doc;
        },
        'Copy layer from document',
      );
    }),

  // --- Slice 15: core engine, menus & shortcuts (§27/§28/§29) ---
  engineReport: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => engineReport(await load(ctx.session.user.id, input.id))),
  renderTile: protectedProcedure
    .input(z.object({ id: z.string(), tx: z.number().int().min(0), ty: z.number().int().min(0) }))
    .query(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      try {
        return await renderTile(doc, input.tx, input.ty);
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  dirtyTiles: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        x: z.number(),
        y: z.number(),
        width: z.number().min(1),
        height: z.number().min(1),
      }),
    )
    .query(async ({ ctx, input }) => dirtyTiles(await load(ctx.session.user.id, input.id), input)),
  renderMip: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        level: z.number().int().min(0).max(31).optional(),
        zoom: z.number().min(0.001).max(64).optional(),
      }),
    )
    .query(async ({ ctx, input }) => renderMip(await load(ctx.session.user.id, input.id), input)),
  documentChecksum: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => documentChecksum(await load(ctx.session.user.id, input.id))),
  journal: protectedProcedure.input(z.object({ id: z.string() })).query(async ({ ctx, input }) => {
    await load(ctx.session.user.id, input.id);
    return journalFor(input.id);
  }),
  recordJournal: protectedProcedure
    .input(z.object({ id: z.string(), operation: z.string().min(1).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const { checksum } = await documentChecksum(doc);
      return { entry: recordJournal(input.id, input.operation, checksum) };
    }),
  backgroundExport: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        format: z.enum(['png', 'jpeg', 'webp', 'tiff', 'gif', 'avif']).default('png'),
        quality: z.number().int().min(1).max(100).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      return { job: queueBackgroundExport(doc, input.format, input.quality ?? 90) };
    }),
  engineJobs: protectedProcedure
    .input(z.object({ id: z.string().optional() }).optional())
    .query(({ input }) => listJobs(input?.id)),
  cancelEngineJob: protectedProcedure
    .input(z.object({ jobId: z.string() }))
    .mutation(({ input }) => {
      const job = cancelJob(input.jobId);
      if (!job) throw new TRPCError({ code: 'NOT_FOUND', message: 'Job not found' });
      return { job };
    }),
  engineJobResult: protectedProcedure.input(z.object({ jobId: z.string() })).query(({ input }) => {
    const found = jobResult(input.jobId);
    if (!found) throw new TRPCError({ code: 'NOT_FOUND', message: 'Job not found' });
    return found;
  }),
  menuCatalogue: protectedProcedure
    .input(
      z
        .object({
          query: z.string().max(200).optional(),
          customisation: z
            .array(
              z.object({
                id: z.string().max(100),
                hidden: z.boolean().optional(),
                color: z.string().max(32).nullable().optional(),
              }),
            )
            .max(500)
            .optional(),
        })
        .optional(),
    )
    .query(({ input }) => ({
      summary: menuSummary(),
      menus: applyMenuCustomisation(input?.customisation ?? []),
      matches: input?.query ? searchMenus(input.query) : [],
    })),
  shortcutCatalogue: protectedProcedure
    .input(
      z
        .object({
          query: z.string().max(200).optional(),
          platform: z.enum(['mac', 'windows', 'linux']).optional(),
        })
        .optional(),
    )
    .query(({ input }) => {
      const platform = input?.platform ?? 'windows';
      return {
        shortcuts: searchShortcuts(input?.query ?? '').map((b) => ({
          ...b,
          displayKeys: shortcutForPlatform(b, platform),
        })),
        total: SHORTCUT_CATALOGUE.length,
        toolGroups: TOOL_GROUPS,
        conflicts: engineShortcutConflicts(),
      };
    }),
  validateShortcutSet: protectedProcedure
    .input(z.object({ overrides: z.record(z.string(), z.string().max(64)) }))
    .query(({ input }) => validateShortcutSet(input.overrides)),
  cycleTool: protectedProcedure
    .input(
      z.object({
        key: z.string().length(1),
        currentTool: z.string().max(64),
        backwards: z.boolean().optional(),
      }),
    )
    .query(({ input }) => ({ tool: cycleTool(input.key, input.currentTool, input.backwards) })),
  numberKeyPercent: protectedProcedure
    .input(z.object({ digits: z.string().max(2) }))
    .query(({ input }) => ({ percent: numberKeyPercent(input.digits) })),
  cycleBlendMode: protectedProcedure
    .input(
      z.object({ current: z.string().max(32), direction: z.union([z.literal(1), z.literal(-1)]) }),
    )
    .query(({ input }) => ({ blendMode: cycleBlendMode(input.current, input.direction) })),
  blendModeForLetter: protectedProcedure
    .input(z.object({ letter: z.string().length(1) }))
    .query(({ input }) => ({ blendMode: blendModeForLetter(input.letter) })),

  // --- Slice 16: options bar & dialogs (§30/§31) ---
  toolOptionsCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      tools: searchToolOptions(input?.query ?? ''),
      total: TOOL_OPTIONS_CATALOGUE.length,
    })),
  toolOptionsState: protectedProcedure.query(async ({ ctx }) => {
    const state = await loadToolOptions(ctx.session.user.id);
    return { state, changed: diffToolOptions(state) };
  }),
  saveToolOptions: protectedProcedure
    .input(z.object({ state: z.record(z.string(), z.record(z.string(), z.unknown())) }))
    .mutation(async ({ ctx, input }) => saveToolOptions(ctx.session.user.id, input.state)),
  resetToolOptions: protectedProcedure
    .input(z.object({ tool: z.string().max(64).optional() }).optional())
    .mutation(async ({ ctx, input }) => {
      const current = await loadToolOptions(ctx.session.user.id);
      return saveToolOptions(ctx.session.user.id, resetToolOptions(current, input?.tool));
    }),
  toolBehaviour: protectedProcedure
    .input(
      z.object({
        canvas: z.object({ width: z.number().min(1), height: z.number().min(1) }),
        cropPreset: z.string().max(32).optional(),
        selectionOperation: z.enum(['new', 'add', 'subtract', 'intersect']).optional(),
        currentMask: z.array(z.number()).max(1_000_000).optional(),
        nextMask: z.array(z.number()).max(1_000_000).optional(),
        straightenFrom: z.object({ x: z.number(), y: z.number() }).optional(),
        straightenTo: z.object({ x: z.number(), y: z.number() }).optional(),
        brush: z.record(z.string(), z.unknown()).optional(),
        pressure: z.number().min(0).max(1).optional(),
        strokePoints: z
          .array(z.object({ x: z.number(), y: z.number() }))
          .max(10000)
          .optional(),
        smoothing: z.number().min(0).max(100).optional(),
        symmetry: z.string().max(16).optional(),
        rects: z
          .array(
            z.object({
              x: z.number(),
              y: z.number(),
              width: z.number(),
              height: z.number(),
            }),
          )
          .max(1000)
          .optional(),
        align: z.string().max(16).optional(),
        distribute: z.string().max(16).optional(),
        zoomMode: z.string().max(16).optional(),
        viewport: z.object({ width: z.number().min(1), height: z.number().min(1) }).optional(),
        resolutionPpi: z.number().min(1).max(2400).optional(),
        sliceStart: z.object({ x: z.number(), y: z.number() }).optional(),
        sliceOptions: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .query(({ input }) => ({
      cropRect: input.cropPreset ? cropRectForRatio(input.canvas, input.cropPreset) : undefined,
      selectionMask:
        input.currentMask && input.nextMask
          ? Array.from(
              combineSelectionMask(
                input.currentMask,
                input.nextMask,
                input.selectionOperation ?? 'new',
              ),
            )
          : undefined,
      straightenAngle:
        input.straightenFrom && input.straightenTo
          ? straightenAngle(input.straightenFrom, input.straightenTo)
          : undefined,
      brush: input.brush
        ? brushDynamics(
            input.brush as Record<string, boolean | number | string>,
            input.pressure ?? 1,
          )
        : undefined,
      smoothedStroke: input.strokePoints
        ? smoothStrokePoints(input.strokePoints, input.smoothing ?? 0)
        : undefined,
      symmetryPoints:
        input.symmetry && input.strokePoints?.[0]
          ? symmetryPoints(input.strokePoints[0], input.canvas, input.symmetry)
          : undefined,
      aligned: input.rects && input.align ? alignRects(input.rects, input.align) : undefined,
      distributed:
        input.rects && input.distribute
          ? distributeRects(input.rects, input.distribute)
          : undefined,
      zoomScale:
        input.zoomMode && input.viewport
          ? zoomScale(input.zoomMode, input.canvas, input.viewport, input.resolutionPpi)
          : undefined,
      sliceRect:
        input.sliceStart && input.sliceOptions
          ? sliceRect(
              input.sliceStart,
              input.sliceOptions as Record<string, boolean | number | string>,
              input.canvas,
            )
          : undefined,
    })),
  dialogCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      dialogs: searchDialogs(input?.query ?? ''),
      total: DIALOG_CATALOGUE.length,
      available: DIALOG_CATALOGUE.filter((d) => d.available).length,
    })),
  imageSizeEstimate: protectedProcedure
    .input(
      z.object({
        width: z.number().min(1).max(300000),
        height: z.number().min(1).max(300000),
        channels: z.number().int().min(1).max(64).optional(),
        bitDepth: z.number().int().min(1).max(32).optional(),
        layers: z.number().int().min(1).max(8000).optional(),
      }),
    )
    .query(({ input }) => imageSizeEstimate(input)),
  presetLibrary: protectedProcedure.query(async ({ ctx }) => ({
    library: await loadPresetLibrary(ctx.session.user.id),
    types: [...PRESET_TYPES],
  })),
  presetManager: protectedProcedure
    .input(
      z.object({
        type: z.enum(PRESET_TYPES),
        action: z.enum(['load', 'append', 'replace', 'reset', 'rename', 'delete']),
        items: z
          .array(
            z.object({
              name: z.string().max(200),
              data: z.record(z.string(), z.unknown()).optional(),
            }),
          )
          .max(1000)
          .optional(),
        name: z.string().max(200).optional(),
        newName: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const library = await loadPresetLibrary(ctx.session.user.id);
      try {
        const next = presetManagerOp(library, input);
        return { library: await savePresetLibrary(ctx.session.user.id, next) };
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  resolutionPlan: protectedProcedure
    .input(
      z.object({
        missing: z
          .array(
            z.object({
              kind: z.enum(['font', 'link', 'profile']),
              name: z.string().max(500),
              suggestion: z.string().max(500).optional(),
            }),
          )
          .max(1000),
        policy: z.record(z.string(), z.string().max(500)).optional(),
        overrides: z.record(z.string(), z.string().max(500)).optional(),
      }),
    )
    .query(({ input }) =>
      resolutionPlan(
        input.missing,
        input.policy as Partial<Record<'font' | 'link' | 'profile', string>> | undefined,
        input.overrides,
      ),
    ),

  // --- Slice 17: presets & content libraries (§32) ---
  presetCatalogue: protectedProcedure
    .input(
      z
        .object({
          query: z.string().max(200).optional(),
          type: z.enum(PRESET_CONTENT_TYPES).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const state = await loadPresetContent(ctx.session.user.id);
      return {
        summary: presetCatalogueSummary(),
        sets: BUILTIN_PRESET_SETS.filter((s) => !input?.type || s.type === input.type).map((s) => ({
          id: s.id,
          type: s.type,
          name: s.name,
          description: s.description,
          count: s.items.length,
        })),
        matches: searchPresets(input?.query ?? '', {
          type: input?.type,
          userItems: state.items,
        }).map((hit) => ({ ...hit, thumbnail: presetThumbnail(hit, state.thumbnailSize) })),
      };
    }),
  presetContentState: protectedProcedure.query(async ({ ctx }) => ({
    state: await loadPresetContent(ctx.session.user.id),
  })),
  presetContentOp: protectedProcedure
    .input(
      z.object({
        action: z.enum([
          'add',
          'rename',
          'delete',
          'duplicate',
          'create-group',
          'rename-group',
          'delete-group',
          'move',
          'load-set',
          'reset-type',
          'set-thumbnail-size',
        ]),
        type: z.enum(PRESET_CONTENT_TYPES).optional(),
        id: z.string().max(300).optional(),
        name: z.string().max(200).optional(),
        newName: z.string().max(200).optional(),
        group: z.string().max(200).optional(),
        index: z.number().int().min(0).max(10000).optional(),
        setId: z.string().max(300).optional(),
        mode: z.enum(['append', 'replace']).optional(),
        size: z.enum(['small', 'medium', 'large', 'list']).optional(),
        tags: z.array(z.string().max(64)).max(20).optional(),
        data: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const state = await loadPresetContent(ctx.session.user.id);
      const op = (
        input.action === 'add'
          ? {
              action: 'add',
              item: {
                type: input.type as PresetContentType,
                name: input.name ?? 'Untitled preset',
                group: input.group ?? 'Ungrouped',
                tags: input.tags ?? [],
                data: input.data ?? {},
              },
            }
          : input
      ) as PresetContentOp;
      try {
        return { state: await savePresetContent(ctx.session.user.id, presetContentOp(state, op)) };
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  exportPresetFile: protectedProcedure
    .input(z.object({ type: z.enum(PRESET_CONTENT_TYPES).optional() }).optional())
    .query(async ({ ctx, input }) =>
      exportPresetFile(await loadPresetContent(ctx.session.user.id), input?.type),
    ),
  importPresetFile: protectedProcedure
    .input(
      z.object({
        content: z.string().max(5_000_000),
        mode: z.enum(['append', 'replace']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        const result = importPresetFile(
          await loadPresetContent(ctx.session.user.id),
          input.content,
          input.mode ?? 'append',
        );
        return {
          state: await savePresetContent(ctx.session.user.id, result.state),
          added: result.added,
          renamed: result.renamed,
        };
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  presetApplyPlan: protectedProcedure
    .input(z.object({ id: z.string().max(300) }))
    .query(async ({ ctx, input }) => {
      const state = await loadPresetContent(ctx.session.user.id);
      const hit = searchPresets('', { userItems: state.items, limit: 5000 }).find(
        (i) => i.id === input.id,
      );
      if (!hit) throw new TRPCError({ code: 'NOT_FOUND', message: `Unknown preset ${input.id}` });
      return presetApplyPlan(hit);
    }),
  sampleContent: protectedProcedure.query(() => ({
    samples: SAMPLE_IMAGES,
    tutorials: TUTORIALS,
  })),
  // --- Slice 18: tool inventory verification (§33) ---
  toolInventory: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      summary: toolInventorySummary(),
      tools: searchTools(input?.query ?? ''),
    })),
  verifyTools: protectedProcedure.query(() => verifyToolInventory()),
  toolProbe: protectedProcedure.input(z.object({ id: z.string().max(100) })).query(({ input }) => {
    try {
      return verifyTool(input.id);
    } catch (e) {
      throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
    }
  }),
  // --- Slice 19: verification matrices (§34) ---
  verificationCatalogue: protectedProcedure.query(() => verificationCatalogue()),
  // --- Slice 20: filter-by-filter verification (§35) ---
  filterCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      summary: filterCatalogueSummary(),
      filters: searchFilters(input?.query ?? ''),
    })),
  verifyFilters: protectedProcedure
    .input(z.object({ group: z.string().max(60).optional() }).optional())
    .query(({ input }) => verifyFilters(input?.group)),
  filterProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return verifyFilter(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  // --- Slice 21: Camera Raw panel-by-panel verification (§36) ---
  rawPanelCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => rawPanelCatalogue(input?.query)),
  verifyRawPanels: protectedProcedure.query(() => verifyRawPanels()),
  rawPanelProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return verifyRawPanel(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  rawHistogram: protectedProcedure.input(layerInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    const layer = layerOf(doc, input.layerId);
    const sharp = (await import('sharp')).default;
    const { data } = await sharp(Buffer.from(layer.pngBase64, 'base64'))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return rawHistogram(data);
  }),
  // --- Slice 22: scripting / plugin API surface (§37) ---
  scriptApiCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => {
      const areas = input?.query ? searchScriptApi(input.query) : SCRIPT_API_AREAS;
      return { areas, summary: scriptApiSummary() };
    }),
  verifyScriptApi: protectedProcedure.query(() => verifyScriptApi()),
  scriptApiProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(async ({ input }) => {
      try {
        return await scriptApiProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  pluginLifecycle: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        op: z.enum(['install', 'update', 'remove', 'enable', 'disable']),
        manifest: z.unknown().optional(),
        pluginId: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      let log: string[] = [];
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        (d) => {
          const state = normalizeAutomationState(d.automation);
          let action: Parameters<typeof pluginLifecycle>[1];
          if (input.op === 'install' || input.op === 'update') {
            const { plugin, errors } = validatePluginManifest(input.manifest);
            if (!plugin) throw new TRPCError({ code: 'BAD_REQUEST', message: errors.join('; ') });
            action = { op: input.op, plugin };
          } else {
            if (!input.pluginId)
              throw new TRPCError({ code: 'BAD_REQUEST', message: 'pluginId is required' });
            action = { op: input.op, pluginId: input.pluginId };
          }
          try {
            const result = pluginLifecycle(state.plugins, action);
            log = result.log;
            d.automation = { ...state, plugins: result.plugins };
          } catch (e) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
          }
          return d;
        },
        `Plugin ${input.op}`,
      );
      return { doc, log, plugins: normalizeAutomationState(doc.automation).plugins };
    }),
  // --- Slice 23: import workflows (§38) ---
  importCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      sources: searchImportSources(input?.query ?? ''),
      summary: importSummary(),
      illustratorPasteOptions: ILLUSTRATOR_PASTE_OPTIONS,
      scanner: scannerStatus(),
    })),
  verifyImport: protectedProcedure.query(() => verifyImportWorkflows()),
  importProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(async ({ input }) => {
      try {
        return await importProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  placeImage: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(200),
        dataBase64: b64,
        linked: z.boolean().optional(),
        sourceRef: z.string().max(1000).optional(),
        transform: z
          .object({
            scalePercent: z.number().min(0.1).max(6400).optional(),
            width: z.number().min(1).max(65536).optional(),
            height: z.number().min(1).max(65536).optional(),
            rotation: z.number().min(-3600).max(3600).optional(),
            anchor: z
              .enum([
                'top-left',
                'top',
                'top-right',
                'left',
                'centre',
                'right',
                'bottom-left',
                'bottom',
                'bottom-right',
              ])
              .optional(),
            x: z.number().min(-65536).max(65536).optional(),
            y: z.number().min(-65536).max(65536).optional(),
            fit: z.boolean().optional(),
          })
          .optional(),
        rasterise: z
          .object({
            page: z.number().int().min(1).max(10000).optional(),
            dpi: z.number().min(9).max(2400).optional(),
            antiAlias: z.boolean().optional(),
            cropBox: z.enum(['media', 'crop', 'trim', 'bleed', 'art']).optional(),
          })
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await mutate(
          ctx.session.user.id,
          input.id,
          async (doc) => {
            await placeIntoDocument(doc, {
              name: input.name,
              buffer: Buffer.from(input.dataBase64, 'base64'),
              linked: input.linked,
              sourceRef: input.sourceRef,
              transform: input.transform,
              rasterise: input.rasterise,
            });
            return doc;
          },
          input.linked ? 'Place Linked' : 'Place Embedded',
        );
      } catch (e) {
        if (e instanceof TRPCError) throw e;
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  replacePlacedContents: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerId: z.string(),
        name: z.string().min(1).max(200),
        dataBase64: b64,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await mutate(
          ctx.session.user.id,
          input.id,
          async (doc) => {
            await replacePlacedContents(
              doc,
              input.layerId,
              input.name,
              Buffer.from(input.dataBase64, 'base64'),
            );
            return doc;
          },
          'Replace Contents',
        );
      } catch (e) {
        if (e instanceof TRPCError) throw e;
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  loadIntoStack: protectedProcedure
    .input(
      z.object({
        files: z
          .array(z.object({ name: z.string().min(1).max(200), dataBase64: b64 }))
          .min(1)
          .max(100),
        sortByName: z.boolean().optional(),
        smart: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        const doc = await loadFilesIntoStack(
          input.files.map((f) => ({
            name: f.name,
            buffer: Buffer.from(f.dataBase64, 'base64'),
          })),
          { sortByName: input.sortByName, smart: input.smart },
        );
        return store(ctx.session.user.id, doc);
      } catch (e) {
        if (e instanceof TRPCError) throw e;
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  pasteClipboardImage: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        dataBase64: b64,
        policy: z.enum(['ask', 'assume-working', 'convert', 'discard']).optional(),
        embeddedProfile: z.string().max(200).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const existing = await load(ctx.session.user.id, input.id);
      const decision = clipboardProfileDecision(
        input.policy ?? 'ask',
        input.embeddedProfile ?? null,
        String(existing.profile ?? 'sRGB'),
      );
      if (decision.action === 'needs-dialog') return { decision, doc: existing };
      try {
        let result: Awaited<ReturnType<typeof pasteClipboard>> | undefined;
        const doc = await mutate(
          ctx.session.user.id,
          input.id,
          async (d) => {
            result = await pasteClipboard(
              d,
              Buffer.from(input.dataBase64, 'base64'),
              input.policy ?? 'ask',
              input.embeddedProfile ?? null,
            );
            return d;
          },
          'Paste',
        );
        return { decision: result?.decision ?? decision, doc };
      } catch (e) {
        if (e instanceof TRPCError) throw e;
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  importImageFromUrl: protectedProcedure
    .input(
      z.object({
        id: z.string().optional(),
        url: z.string().min(1).max(4000),
        linked: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        const { name, buffer } = await importFromUrl(input.url);
        if (!input.id) return store(ctx.session.user.id, await importImage(name, buffer));
        return await mutate(
          ctx.session.user.id,
          input.id,
          async (doc) => {
            await placeIntoDocument(doc, {
              name,
              buffer,
              linked: input.linked,
              sourceRef: input.url,
            });
            return doc;
          },
          'Import from URL',
        );
      } catch (e) {
        if (e instanceof TRPCError) throw e;
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  videoFramesToLayers: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(200),
        dataBase64: b64,
        fps: z.number().min(0.1).max(60).optional(),
        count: z.number().int().min(1).max(200).optional(),
        start: z.number().min(0).max(86400).optional(),
        end: z.number().min(0).max(86400).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await mutate(
          ctx.session.user.id,
          input.id,
          async (doc) => {
            await videoFramesToLayers(doc, input.name, Buffer.from(input.dataBase64, 'base64'), {
              fps: input.fps,
              count: input.count,
              start: input.start,
              end: input.end,
            });
            return doc;
          },
          'Video Frames to Layers',
        );
      } catch (e) {
        if (e instanceof TRPCError) throw e;
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  // --- Slice 24: error, empty & edge states (§39) ---
  edgeCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchEdgeCases(input?.query ?? ''),
      summary: edgeSummary(),
    })),
  verifyEdgeStates: protectedProcedure.query(() => verifyEdgeStates()),
  edgeProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(async ({ input }) => {
      try {
        return await edgeProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  documentHealth: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return healthReport(doc);
  }),
  recoverOpen: protectedProcedure
    .input(z.object({ name: z.string().min(1).max(200), dataBase64: b64 }))
    .mutation(async ({ ctx, input }) => {
      const result = await recoverOpen(input.name, Buffer.from(input.dataBase64, 'base64'));
      return {
        diagnosis: result.diagnosis,
        salvaged: result.salvaged,
        doc: result.doc ? await store(ctx.session.user.id, result.doc) : null,
      };
    }),
  conflictPlan: protectedProcedure
    .input(z.object({ id: z.string().max(64), otherId: z.string().max(64) }))
    .query(async ({ ctx, input }) => {
      const local = await load(ctx.session.user.id, input.id);
      const remote = await load(ctx.session.user.id, input.otherId);
      return conflictPlanForDocs(local, remote);
    }),
  // --- Slice 25: print & prepress verification (§40) ---
  prepressCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchPrepressCases(input?.query ?? ''),
      summary: prepressSummary(),
    })),
  verifyPrepress: protectedProcedure.query(() => verifyPrepress()),
  prepressProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(async ({ input }) => {
      try {
        return await prepressProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  prepressReport: protectedProcedure
    .input(idInput.extend({ inkLimitPct: z.number().min(100).max(400).optional() }))
    .query(async ({ ctx, input }) =>
      prepressReport(await load(ctx.session.user.id, input.id), {
        inkLimitPct: input.inkLimitPct,
      }),
    ),
  halftonePlate: protectedProcedure
    .input(
      idInput.extend({
        channel: z.string().max(100).optional(),
        frequencyLpi: z.number().min(20).max(400).optional(),
        angleDeg: z.number().min(0).max(180).optional(),
        shape: z.enum(['round', 'diamond', 'square', 'ellipse', 'line']).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      try {
        return await halftonePlate(await load(ctx.session.user.id, input.id), input);
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  trapPreview: protectedProcedure
    .input(idInput.extend({ widthPt: z.number().min(0).max(5).optional() }))
    .query(async ({ ctx, input }) =>
      trapPreview(await load(ctx.session.user.id, input.id), input.widthPt ?? 0.25),
    ),
  exportPdfX: protectedProcedure
    .input(
      idInput.extend({
        outputIntent: z.string().max(100).optional(),
        iccProfileBase64: b64.optional(),
        marks: z.boolean().optional(),
        spotPlatePages: z.boolean().optional(),
        bleedMm: z.number().min(0).max(25).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      exportPdfX(await load(ctx.session.user.id, input.id), input),
    ),
  validatePdf: protectedProcedure
    .input(z.object({ dataBase64: b64 }))
    .query(({ input }) => validatePdfBytes(Buffer.from(input.dataBase64, 'base64'))),
  // --- Slice 26: additional detail verification (§41) ---
  detailCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchDetailCases(input?.query ?? ''),
      summary: detailSummary(),
      proofPresets: PROOF_PRESETS,
    })),
  verifyDetail: protectedProcedure.query(() => verifyDetail()),
  detailProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(async ({ input }) => {
      try {
        return await detailProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  detailReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => detailReport(await load(ctx.session.user.id, input.id))),
  detailProofPreview: protectedProcedure
    .input(
      idInput.extend({
        preset: z.enum([
          'working-cmyk',
          'legacy-macintosh-rgb',
          'legacy-windows-rgb',
          'monitor-rgb',
          'internet-srgb',
          'protanopia',
          'deuteranopia',
          'tritanopia',
          'achromatopsia',
        ]),
      }),
    )
    .query(async ({ ctx, input }) =>
      detailProofPreview(await load(ctx.session.user.id, input.id), input.preset),
    ),
  exportColourTable: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => exportColourTable(await load(ctx.session.user.id, input.id))),
  importColourTable: protectedProcedure.input(z.object({ dataBase64: b64 })).query(({ input }) => {
    try {
      return importColourTable(input.dataBase64);
    } catch (e) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
    }
  }),
  shapeExport: protectedProcedure
    .input(
      z.object({
        kind: z.enum(['rect', 'rounded-rect', 'ellipse', 'polygon', 'star', 'line', 'path']),
        x: z.number(),
        y: z.number(),
        width: z.number().min(0).max(100000),
        height: z.number().min(0).max(100000),
        cornerRadius: z.number().min(0).optional(),
        sides: z.number().int().min(3).max(64).optional(),
        starRatio: z.number().min(0).max(1).optional(),
        fill: z.string().max(64).optional(),
        stroke: z.string().max(64).optional(),
        strokeWidth: z.number().min(0).max(200).optional(),
        dash: z.array(z.number().min(0)).max(16).optional(),
        pathData: z.string().max(100000).optional(),
      }),
    )
    .query(({ input }) => shapeExport(input)),
  parseSvgPaste: protectedProcedure
    .input(z.object({ svg: z.string().max(2 * 1024 * 1024) }))
    .query(({ input }) => parseSvgPasteReport(input.svg)),
  // --- Slice 27: interactive surfaces & session verification (§42) ---
  interactiveCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchInteractiveCases(input?.query ?? ''),
      summary: interactiveSummary(),
    })),
  verifyInteractive: protectedProcedure.query(() => verifyInteractive()),
  interactiveProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return interactiveProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  interactiveReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => interactiveReport(await load(ctx.session.user.id, input.id))),
  mixerStroke: protectedProcedure
    .input(
      idInput.extend({
        wet: z.number().min(0).max(1).optional(),
        mix: z.number().min(0).max(1).optional(),
        flow: z.number().min(0).max(1).optional(),
        load: z.number().min(0).max(1).optional(),
      }),
    )
    .query(async ({ ctx, input }) =>
      mixerStroke(await load(ctx.session.user.id, input.id), {
        wet: input.wet ?? 0.5,
        mix: input.mix ?? 0.5,
        flow: input.flow ?? 0.8,
        load: input.load ?? 0.8,
      }),
    ),
  // --- Slice 28: metadata & File Info verification (§43) ---
  metadataCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchMetadataCases(input?.query ?? ''),
      summary: metadataSummary(),
    })),
  verifyMetadata: protectedProcedure.query(() => verifyMetadata()),
  metadataProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(async ({ input }) => {
      try {
        return await metadataProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  metadataReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => metadataReport(await load(ctx.session.user.id, input.id))),
  exportWithMetadata: protectedProcedure
    .input(
      idInput.extend({
        format: z.enum(['jpeg', 'png']),
        policy: z.enum(['none', 'copyright', 'contact', 'all']),
      }),
    )
    .query(async ({ ctx, input }) =>
      exportWithMetadata(await load(ctx.session.user.id, input.id), input.format, input.policy),
    ),
  parseMetadata: protectedProcedure
    .input(z.object({ base64: z.string().max(32 * 1024 * 1024) }))
    .query(({ input }) => parseMetadataFile(input.base64)),
  // --- Slice 29: colour management & ICC verification (§44) ---
  colourCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchColourCases(input?.query ?? ''),
      summary: colourSummary(),
    })),
  verifyColour: protectedProcedure.query(() => verifyColour()),
  colourProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return colourProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  colourReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => colourReport(await load(ctx.session.user.id, input.id))),
  exportWithProfile: protectedProcedure
    .input(
      idInput.extend({
        format: z.enum(['jpeg', 'png']),
        space: z.enum(['srgb', 'adobe-rgb', 'prophoto', 'display-p3']),
      }),
    )
    .query(async ({ ctx, input }) =>
      exportWithProfile(await load(ctx.session.user.id, input.id), input.format, input.space),
    ),
  parseProfile: protectedProcedure
    .input(z.object({ base64: z.string().max(32 * 1024 * 1024) }))
    .query(({ input }) => parseProfileFile(input.base64)),
  // --- Slice 30: selection & masking verification (§45) ---
  selectionCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchSelectionCases(input?.query ?? ''),
      summary: selectionSummary(),
    })),
  verifySelection: protectedProcedure.query(() => verifySelection()),
  selectionProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return selectionProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  selectionReport: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return { ...selectionReport(doc), ranges: await rangeReport(doc) };
  }),
  refineSelection: protectedProcedure
    .input(
      idInput.extend({
        radius: z.number().min(0).max(250),
        smartRadius: z.boolean(),
        contrast: z.number().min(0).max(1),
        shiftEdge: z.number().min(-100).max(100),
        feather: z.number().min(0).max(250),
      }),
    )
    .query(async ({ ctx, input }) =>
      refineSelection(await load(ctx.session.user.id, input.id), input),
    ),
  // --- Slice 31: layers & compositing verification (§46) ---
  layersCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchLayersCases(input?.query ?? ''),
      summary: layersSummary(),
    })),
  verifyLayers: protectedProcedure.query(() => verifyLayers()),
  layersProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return layersProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  layersReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => layersReport(await load(ctx.session.user.id, input.id))),
  blendPreview: protectedProcedure
    .input(
      idInput.extend({
        mode: z.enum(LAYER_BLEND_MODES as [string, ...string[]]),
        opacity: z.number().min(0).max(1),
        color: z.object({
          r: z.number().min(0).max(255),
          g: z.number().min(0).max(255),
          b: z.number().min(0).max(255),
        }),
      }),
    )
    .query(async ({ ctx, input }) =>
      blendPreview(await load(ctx.session.user.id, input.id), {
        mode: input.mode as (typeof LAYER_BLEND_MODES)[number],
        opacity: input.opacity,
        color: input.color,
      }),
    ),
  // --- Slice 32: transform & warp verification (§47) ---
  transformCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchTransformCases(input?.query ?? ''),
      summary: transformSummary(),
    })),
  verifyTransform: protectedProcedure.query(() => verifyTransform()),
  transformProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return transformProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  transformReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => transformReport(await load(ctx.session.user.id, input.id))),
  warpPreview: protectedProcedure
    .input(
      idInput.extend({
        preset: z.enum(WARP_PRESETS as unknown as [string, ...string[]]),
        bend: z.number().min(-1).max(1),
      }),
    )
    .query(async ({ ctx, input }) =>
      warpPreview(await load(ctx.session.user.id, input.id), {
        preset: input.preset as WarpPreset,
        bend: input.bend,
      }),
    ),
  // --- Slice 33: type & shape verification (§48) ---
  typeShapeCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchTypeShapeCases(input?.query ?? ''),
      summary: typeShapeSummary(),
    })),
  verifyTypeShape: protectedProcedure.query(() => verifyTypeShape()),
  typeShapeProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return typeShapeProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  typeShapeReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => typeShapeReport(await load(ctx.session.user.id, input.id))),
  typeShapePreview: protectedProcedure
    .input(
      idInput.extend({
        shape: z.enum(['rounded-rect', 'ellipse', 'star', 'polygon']),
        warp: z.enum(['arc', 'bulge', 'wave', 'twist', 'none']),
        bend: z.number().min(-100).max(100),
      }),
    )
    .query(async ({ ctx, input }) =>
      typeShapePreview(await load(ctx.session.user.id, input.id), {
        shape: input.shape,
        warp: input.warp,
        bend: input.bend,
      }),
    ),
  // --- Slice 34: painting & brush verification (§49) ---
  paintingCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchPaintingCases(input?.query ?? ''),
      summary: paintingSummary(),
    })),
  verifyPainting: protectedProcedure.query(() => verifyPainting()),
  paintingProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return paintingProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  paintingReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => paintingReport(await load(ctx.session.user.id, input.id))),
  paintingPreview: protectedProcedure
    .input(
      idInput.extend({
        symmetry: z.enum([
          'vertical',
          'horizontal',
          'dual-axis',
          'diagonal',
          'parallel',
          'radial',
          'circle',
          'mandala',
          'spiral',
          'wavy',
        ]),
        hardness: z.number().min(0).max(1),
        size: z.number().min(4).max(200),
      }),
    )
    .query(async ({ ctx, input }) =>
      paintingPreview(await load(ctx.session.user.id, input.id), {
        symmetry: input.symmetry as SymmetryMode,
        hardness: input.hardness,
        size: input.size,
      }),
    ),
  // --- Slice 35: adjustments & tone verification (§50) ---
  adjustmentsCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchAdjustmentsCases(input?.query ?? ''),
      summary: adjustmentsSummary(),
    })),
  verifyAdjustments: protectedProcedure.query(() => verifyAdjustments()),
  adjustmentsProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return adjustmentsProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  adjustmentsReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => adjustmentsReport(await load(ctx.session.user.id, input.id))),
  adjustmentsPreview: protectedProcedure
    .input(
      idInput.extend({
        adjustment: z.enum([
          'levels',
          'curves',
          'hue-saturation',
          'vibrance',
          'black-white',
          'colour-balance',
          'invert',
          'posterize',
        ]),
        amount: z.number().min(-100).max(100),
      }),
    )
    .query(async ({ ctx, input }) =>
      adjustmentsPreview(await load(ctx.session.user.id, input.id), {
        adjustment: input.adjustment as PreviewAdjustment,
        amount: input.amount,
      }),
    ),
  // --- Slice 36: retouching & repair verification (§51) ---
  retouchCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchRetouchCases(input?.query ?? ''),
      summary: retouchSummary(),
    })),
  verifyRetouch: protectedProcedure.query(() => verifyRetouch()),
  retouchProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return retouchProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  retouchReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => retouchReport(await load(ctx.session.user.id, input.id))),
  retouchPreview: protectedProcedure
    .input(
      idInput.extend({
        tool: z.enum(['spot-heal', 'clone', 'dodge', 'burn', 'sponge', 'dust']),
        amount: z.number().min(-100).max(100),
      }),
    )
    .query(async ({ ctx, input }) =>
      retouchPreview(await load(ctx.session.user.id, input.id), {
        tool: input.tool as PreviewRetouchTool,
        amount: input.amount,
      }),
    ),
  // --- Slice 37: history, undo & snapshots verification (§52) ---
  historyCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchHistoryCases(input?.query ?? ''),
      summary: historySummary(),
    })),
  verifyHistory: protectedProcedure.query(() => verifyHistory()),
  historyProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return historyProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  historyReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => historyReport(await load(ctx.session.user.id, input.id))),
  historyPreview: protectedProcedure
    .input(
      idInput.extend({
        steps: z.number().int().min(-10).max(10),
        nonLinear: z.boolean(),
      }),
    )
    .query(async ({ ctx, input }) =>
      historyPreview(await load(ctx.session.user.id, input.id), {
        steps: input.steps,
        nonLinear: input.nonLinear,
      }),
    ),

  // --- Slice 35: generators & asset export (§1) ---
  generatorCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(async ({ ctx, input }) => {
      const state = await loadGeneratorState(dirFor(ctx.session.user.id));
      return {
        cases: searchGeneratorCases(input?.query ?? ''),
        summary: generatorSummary(),
        quickExport: state.quickExport,
        hooks: state.hooks,
      };
    }),
  generatorPlan: protectedProcedure
    .input(idInput.extend({ includeHidden: z.boolean().optional() }))
    .query(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const state = await loadGeneratorState(dirFor(ctx.session.user.id));
      return {
        ...generatorPlan(doc, input.includeHidden),
        state: documentGeneratorState(state, doc),
      };
    }),
  setGeneratorsEnabled: protectedProcedure
    .input(
      idInput.extend({
        enabled: z.boolean(),
        folder: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const accountDir = dirFor(ctx.session.user.id);
      const state = await loadGeneratorState(accountDir);
      const entry = documentGeneratorState(state, doc);
      state.documents[doc.id] = {
        enabled: input.enabled,
        folder: input.folder ?? entry.folder,
        lastRunAt: entry.lastRunAt,
        lastAssets: entry.lastAssets,
      };
      await saveGeneratorState(accountDir, state);
      // Enabling runs the generators immediately (auto-export).
      const run = input.enabled ? await runGenerators(accountDir, doc) : null;
      return { state: documentGeneratorState(await loadGeneratorState(accountDir), doc), run };
    }),
  runGenerators: protectedProcedure
    .input(
      idInput.extend({
        folder: z.string().max(300).optional(),
        includeHidden: z.boolean().optional(),
        queue: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      runGenerators(dirFor(ctx.session.user.id), await load(ctx.session.user.id, input.id), {
        folder: input.folder,
        includeHidden: input.includeHidden,
        queue: input.queue,
      }),
    ),
  exportLayersToFiles: protectedProcedure
    .input(
      idInput.extend({
        settings: exportSettingsInput.optional(),
        folder: z.string().max(300).optional(),
        includeHidden: z.boolean().optional(),
        queue: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      exportLayersToFiles(
        dirFor(ctx.session.user.id),
        await load(ctx.session.user.id, input.id),
        input.settings ?? {},
        { folder: input.folder, includeHidden: input.includeHidden, queue: input.queue },
      ),
    ),
  exportArtboards: protectedProcedure
    .input(
      idInput.extend({
        settings: exportSettingsInput.optional(),
        folder: z.string().max(300).optional(),
        toPdf: z.boolean().optional(),
        queue: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await exportArtboards(
          dirFor(ctx.session.user.id),
          await load(ctx.session.user.id, input.id),
          input.settings ?? {},
          { folder: input.folder, toPdf: input.toPdf, queue: input.queue },
        );
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  exportLayerComps: protectedProcedure
    .input(
      idInput.extend({
        settings: exportSettingsInput.optional(),
        folder: z.string().max(300).optional(),
        toPdf: z.boolean().optional(),
        queue: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await exportLayerComps(
          dirFor(ctx.session.user.id),
          await load(ctx.session.user.id, input.id),
          input.settings ?? {},
          { folder: input.folder, toPdf: input.toPdf, queue: input.queue },
        );
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  quickExport: protectedProcedure
    .input(
      idInput.extend({
        settings: exportSettingsInput.optional(),
        location: z.enum(['assets-folder', 'document-folder', 'custom']).optional(),
        folder: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      quickExport(dirFor(ctx.session.user.id), await load(ctx.session.user.id, input.id), {
        ...(input.settings ?? {}),
        location: input.location,
        folder: input.folder,
      }),
    ),
  exportAs: protectedProcedure
    .input(
      idInput.extend({
        settings: exportSettingsInput.optional(),
        layerId: z.string().max(64).optional(),
        artboardId: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await exportAs(await load(ctx.session.user.id, input.id), input.settings ?? {}, {
          layerId: input.layerId,
          artboardId: input.artboardId,
        });
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  generatorHooks: protectedProcedure
    .input(
      z.object({
        hooks: z
          .array(
            z.object({
              id: z.string().max(64),
              name: z.string().max(100).optional(),
              stage: z.enum(['before-encode', 'after-encode']),
              action: z.enum([
                'set-quality',
                'set-scale',
                'add-suffix',
                'strip-metadata',
                'embed-profile',
                'skip-format',
              ]),
              value: z.string().max(100).optional(),
              enabled: z.boolean().optional(),
            }),
          )
          .max(32)
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const accountDir = dirFor(ctx.session.user.id);
      const state = await loadGeneratorState(accountDir);
      if (input.hooks) {
        state.hooks = input.hooks
          .map(normalizeGeneratorHook)
          .filter((hook): hook is NonNullable<typeof hook> => hook !== null);
        await saveGeneratorState(accountDir, state);
      }
      return { hooks: state.hooks };
    }),
  verifyMatrices: protectedProcedure
    .input(
      z
        .object({
          section: z.enum(['blend', 'adjustments', 'export', 'panels', 'sizes']).optional(),
        })
        .optional(),
    )
    .query(({ input }) => verifyMatrices(input?.section)),
  openSample: protectedProcedure
    .input(z.object({ sampleId: z.string().max(100) }))
    .mutation(async ({ ctx, input }) => {
      try {
        const { name, png } = await renderSamplePng(input.sampleId);
        return store(ctx.session.user.id, await importImage(name, png));
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  // --- Slice 38: export extras + filters verification ---
  exportExtrasCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      summary: exportExtrasSummary(),
      cases: searchExportExtrasCases(input?.query ?? ''),
    })),
  exportColourLookup: protectedProcedure
    .input(
      z.object({
        id: z.string().max(64),
        format: z.enum(['cube', '3dl', 'look', 'icc']).optional(),
        size: z.number().int().min(2).max(256).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      try {
        return exportColourLookup(doc, { format: input.format, size: input.size });
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  packageDocument: protectedProcedure
    .input(z.object({ id: z.string().max(64), folder: z.string().max(500).optional() }))
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      return packageDocument(dirFor(ctx.session.user.id), doc, { folder: input.folder });
    }),
  exportPaths: protectedProcedure
    .input(
      z.object({
        id: z.string().max(64),
        format: z.enum(['ai', 'eps']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      try {
        return await exportPaths(doc, { format: input.format });
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  filtersCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => {
      const q = (input?.query ?? '').trim().toLowerCase();
      const cases = q
        ? FILTERS_CASES.filter((c) =>
            `${c.id} ${c.group} ${c.title} ${c.status}`.toLowerCase().includes(q),
          )
        : FILTERS_CASES;
      return {
        summary: {
          total: FILTERS_CASES.length,
          handled: FILTERS_CASES.filter((c) => c.status === 'handled').length,
          partial: FILTERS_CASES.filter((c) => c.status === 'partial').length,
        },
        cases,
      };
    }),
  filtersReport: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return filtersReport(doc);
  }),
  filtersPreview: protectedProcedure
    .input(
      z.object({
        id: z.string().max(64),
        filter: z.enum([
          'gaussian-blur',
          'motion-blur',
          'sharpen',
          'emboss',
          'find-edges',
          'mosaic',
          'add-noise',
          'clouds',
          'solarize',
          'twirl',
        ]),
        amount: z.number().min(0).max(100),
      }),
    )
    .query(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      return filtersPreview(doc, { filter: input.filter, amount: input.amount });
    }),
  filtersVerify: protectedProcedure.query(() => {
    const result = verifyFiltersCases();
    return { total: result.total, passed: result.passed, results: result.probes };
  }),
});
