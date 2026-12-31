/** Shared store/helpers/inputs for the image router parts (split from ../image.ts). */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  clampHistoryOptions,
  DEFAULT_HISTORY_OPTIONS,
} from '@dockflow/plugin-image/functions/image-analysis';
import {
  type CollaborationState,
  effectiveRole,
  rolePermissions,
} from '@dockflow/plugin-image/functions/image-collaboration';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  ensureCollaborationState,
  loadCollaborationState,
  saveCollaborationState,
} from '../image-collaboration';
import type { ImageDocument } from '../image-core';

/** Image editor router. Every procedure auto-exposes as an MCP tool
 * (dockflow_image_*) via build-tool-registry introspection. */
export const root = join(process.cwd(), 'data', 'image-docs');
export const dirFor = (userId: string) => join(root, userId.replace(/[^\w-]/g, ''));
export const fileFor = (userId: string, id: string) =>
  join(dirFor(userId), `${id.replace(/[^\w-]/g, '')}.json`);
export async function readDocFile(ownerId: string, id: string): Promise<ImageDocument | null> {
  try {
    return JSON.parse(await readFile(fileFor(ownerId, id), 'utf8')) as ImageDocument;
  } catch (error) {
    ignoreCaughtError(
      'read doc file in shared',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  }
}
/** Slice 13 access resolution: own documents first, then documents shared
 * with this account (accepted invite). The document always lives in the
 * owner's directory; collaborators read/write through it by role. */
export async function resolveAccess(userId: string, id: string) {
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
export async function requireAccess(userId: string, id: string, edit = false) {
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
export async function load(userId: string, id: string): Promise<ImageDocument> {
  const access = await resolveAccess(userId, id);
  if (!access) throw new TRPCError({ code: 'NOT_FOUND', message: 'Image document not found' });
  return access.doc;
}
export async function store(userId: string, doc: ImageDocument): Promise<ImageDocument> {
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
export const historyFileFor = (userId: string, id: string) =>
  join(dirFor(userId), `${id.replace(/[^\w-]/g, '')}.history.json`);
export interface HistoryState {
  label: string;
  at: string;
  doc: ImageDocument;
}
export interface History {
  undo: HistoryState[];
  redo: HistoryState[];
}
export async function loadHistory(userId: string, id: string): Promise<History> {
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
  } catch (error) {
    ignoreCaughtError(
      'norm in shared',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return { undo: [], redo: [] };
  }
}
export async function storeHistory(userId: string, id: string, history: History) {
  await mkdir(dirFor(userId), { recursive: true });
  await writeFile(historyFileFor(userId, id), JSON.stringify(history));
}
export const historyOptionsOf = (doc: ImageDocument) =>
  clampHistoryOptions(doc.historyOptions ?? DEFAULT_HISTORY_OPTIONS);
/** Every document mutation records the prior state as a labelled history
 * state (cap from history options), appends to the edit log, and creates
 * the opening snapshot on first edit when that option is on. Non-linear
 * history keeps the redo branch instead of clearing it. */
export async function mutate(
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
export const layerOf = (doc: ImageDocument, layerId: string) => {
  const layer = doc.layers.find((l) => l.id === layerId);
  if (!layer) throw new TRPCError({ code: 'NOT_FOUND', message: 'Layer not found' });
  return layer;
};
export const idInput = z.object({ id: z.string().max(64) });
export const exportSettingsInput = z.object({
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

export const layerInput = z.object({ id: z.string(), layerId: z.string() });
export const rgbInput = z.object({
  r: z.number().int().min(0).max(255),
  g: z.number().int().min(0).max(255),
  b: z.number().int().min(0).max(255),
});
export const b64 = z.string().max(96 * 1024 * 1024);
export const filterIdInput = z.enum([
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
export const filterParamsInput = z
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

export const textParamsInput = z.object({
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
export const pathPointInput = z.object({
  x: z.number().min(-16384).max(32768),
  y: z.number().min(-16384).max(32768),
  inX: z.number().optional(),
  inY: z.number().optional(),
  outX: z.number().optional(),
  outY: z.number().optional(),
});
export const pathInput = z.object({
  points: z.array(pathPointInput).min(2).max(5000),
  closed: z.boolean(),
});
export const shapeParamsInput = z.object({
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
export const frameParamsInput = z.object({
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

export const rawNum = z.number().min(-1000).max(1000).optional();
export const curvePointsInput = z
  .array(z.object({ x: z.number().min(0).max(255), y: z.number().min(0).max(255) }))
  .max(32)
  .optional();
export const gradeWheelInput = z
  .object({ hue: rawNum, saturation: rawNum, luminance: rawNum })
  .optional();
export const mixerRangeInput = z
  .object({ hue: rawNum, saturation: rawNum, luminance: rawNum })
  .optional();
export const rawSettingsInput = z.object({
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
export const rawMaskInput = z.object({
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
export const publicCollaborationState = (state: CollaborationState) => ({
  ...state,
  links: state.links.map(({ tokenHash: _tokenHash, ...link }) => link),
  // Mention notifications are per-recipient: the public state never
  // carries them; each caller gets only their own inbox separately.
  notifications: [],
});
export async function collabFor(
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
export const requireSharePermission = (role: string) => {
  if (!rolePermissions(role as never).share) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the owner can share this document' });
  }
};
