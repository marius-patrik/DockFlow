import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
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
  addLayerMask,
  adjustLayer,
  adjustmentLayer,
  applyBrushStroke,
  applyLayerMask,
  blankLayer,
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
  applyFilterToLayer,
  applyRetouchStroke,
  contentAwareFillLayer,
  type FilterId,
  patchLayer,
} from './image-filters';
import {
  focusStackLayers,
  importRawImage,
  mergeHdrLayers,
  photomergeLayers,
  stackStatisticsLayers,
} from './image-merge';
import { developLayer, type RawMask, type RawSettings } from './image-raw';
import {
  BUILTIN_RAW_PRESETS,
  clippingStats,
  parseXmpSettings,
  settingsToXmp,
} from './image-raw-presets';
import {
  listFonts,
  listGlyphs,
  renderFrameLayer,
  renderPathLayer,
  renderShapeLayer,
  renderTextLayer,
  selectionToPath,
} from './image-type-shape';
import { protectedProcedure, t } from './procedure';

/** Image editor router. Every procedure auto-exposes as an MCP tool
 * (dockflow_image_*) via build-tool-registry introspection. */
const root = join(process.cwd(), 'data', 'image-docs');
const dirFor = (userId: string) => join(root, userId.replace(/[^\w-]/g, ''));
const fileFor = (userId: string, id: string) =>
  join(dirFor(userId), `${id.replace(/[^\w-]/g, '')}.json`);
async function load(userId: string, id: string): Promise<ImageDocument> {
  try {
    return JSON.parse(await readFile(fileFor(userId, id), 'utf8')) as ImageDocument;
  } catch {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Image document not found' });
  }
}
async function store(userId: string, doc: ImageDocument): Promise<ImageDocument> {
  doc.updatedAt = new Date().toISOString();
  await mkdir(dirFor(userId), { recursive: true });
  await writeFile(fileFor(userId, doc.id), JSON.stringify(doc));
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
  const doc = await load(userId, id);
  const options = historyOptionsOf(doc);
  const history = await loadHistory(userId, id);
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
  await storeHistory(userId, id, history);
  return store(userId, next);
}
const layerOf = (doc: ImageDocument, layerId: string) => {
  const layer = doc.layers.find((l) => l.id === layerId);
  if (!layer) throw new TRPCError({ code: 'NOT_FOUND', message: 'Layer not found' });
  return layer;
};
const idInput = z.object({ id: z.string().max(64) });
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
  seed: z.number().int().optional(),
});
const rawMaskInput = z.object({
  id: z.string().max(64).optional(),
  name: z.string().max(100).optional(),
  kind: z.enum(['linear', 'radial', 'brush', 'color-range', 'luminance-range']),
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

export const imageRouter = t.router({
  list: protectedProcedure.query(async ({ ctx }) => {
    try {
      const files = await readdir(dirFor(ctx.session.user.id));
      const docs = await Promise.all(
        files
          .filter((f) => f.endsWith('.json') && !f.endsWith('.history.json'))
          .map(
            async (f) =>
              JSON.parse(
                await readFile(join(dirFor(ctx.session.user.id), f), 'utf8'),
              ) as ImageDocument,
          ),
      );
      return docs
        .map(({ layers: _layers, ...rest }) => ({ ...rest, layerCount: _layers.length }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch {
      return [];
    }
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
        await createDocument(input.name, input.width, input.height, input),
      ),
    ),
  delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await rm(fileFor(ctx.session.user.id, input.id), { force: true });
    await rm(historyFileFor(ctx.session.user.id, input.id), { force: true });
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
        doc.layers[i] = await applyBrushStroke(doc.layers[i]!, doc, input);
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
        doc.layers[i] = await gradientFill(layerOf(doc, input.layerId), doc, input);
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
        doc.layers[i] = await adjustLayer(layerOf(doc, input.layerId), doc, input);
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
        const layer = await fillLayerFromParams(doc, input.fill);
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
        doc.layers[i] = await transformLayer(layerOf(doc, input.layerId), doc, input);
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
              params: input.params,
              enabled: true,
              opacity: input.opacity ?? 1,
            },
          ];
          doc.layers[i] = smart;
        } else {
          doc.layers[i] = await applyFilterToLayer(
            layer,
            input.filter as FilterId,
            input.params,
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
          input,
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
      mutate(ctx.session.user.id, input.id, (doc) => convertColorMode(doc, input.mode, input)),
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
      const out = await saveForWeb(doc, input);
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
        dataBase64: (await exportPdf(doc, input)).toString('base64'),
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
        const out = await saveForWeb(doc, input);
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
        const { pngBase64 } = await renderTextLayer(doc, input.text);
        doc.layers.push({
          id: crypto.randomUUID(),
          name: input.text.text.split('\n')[0]?.slice(0, 40) || 'Type',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          kind: 'text',
          text: input.text,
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
        layer.pngBase64 = (await renderTextLayer(doc, input.text)).pngBase64;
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
          shape: input.shape,
          pngBase64: await renderShapeLayer(doc, input.shape),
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
        layer.pngBase64 = await renderShapeLayer(doc, input.shape);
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
          frame: input.frame,
          pngBase64: await renderFrameLayer(doc, input.frame),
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
        layer.pngBase64 = await renderFrameLayer(doc, input.frame);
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
        const merged = await mergeHdrLayers(layers, input);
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
    const doc = await load(ctx.session.user.id, input.id);
    const history = await loadHistory(ctx.session.user.id, input.id);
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
    const history = await loadHistory(userId, input.id);
    const previous = history.undo.pop();
    if (!previous) return load(userId, input.id);
    history.redo.push({
      label: previous.label,
      at: new Date().toISOString(),
      doc: await load(userId, input.id),
    });
    await storeHistory(userId, input.id, history);
    return store(userId, previous.doc);
  }),
  redo: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const userId = ctx.session.user.id;
    const history = await loadHistory(userId, input.id);
    const next = history.redo.pop();
    if (!next) return load(userId, input.id);
    history.undo.push({
      label: next.label,
      at: new Date().toISOString(),
      doc: await load(userId, input.id),
    });
    await storeHistory(userId, input.id, history);
    return store(userId, next.doc);
  }),
  /** Click-to-revert: negative steps undo, positive steps redo. */
  historyJump: protectedProcedure
    .input(z.object({ id: z.string(), steps: z.number().int().min(-200).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const history = await loadHistory(userId, input.id);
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
      await storeHistory(userId, input.id, history);
      return store(userId, current);
    }),
  purgeHistory: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await storeHistory(ctx.session.user.id, input.id, { undo: [], redo: [] });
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
});
