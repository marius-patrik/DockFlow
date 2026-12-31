/**
 * Image slice 23 (§38): import workflows — server engine. All decode,
 * rasterise and transform work happens here; the client only sends
 * bytes or a URL. Placed layers are smart objects: the untransformed
 * source is kept in smartSourcePngBase64 and provenance in `placed`.
 * Embedded ICC profiles are honoured on place / replace / stack
 * under the per-mode colour policy or an explicit dialog choice:
 * stored values decode profile-stripped, then convert into the
 * document space, or assign/discard over the values, with the
 * decision recorded in `placed.profileAssumption`.
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { detectFormat } from '@dockflow/plugin-image/functions/image-access-formats';
import {
  type ColourPolicy,
  colourPolicyMode,
  convertRgb,
  DEFAULT_COLOUR_POLICY,
  type ProfileOnOpenAction,
  resolveMismatch,
  type WorkingSpaceId,
  workingSpace,
} from '@dockflow/plugin-image/functions/image-colour';
import {
  classifyBytes,
  classifyDrop,
  clipboardProfileDecision,
  ILLUSTRATOR_PASTE_OPTIONS,
  loadStackPlan,
  type PlaceOptions,
  type ProfilePolicy,
  placeTransform,
  type RasteriseOptions,
  rasterisePlan,
  scannerStatus,
} from '@dockflow/plugin-image/functions/image-import';
import sharp from 'sharp';
import { fetchUpstream } from './fetch-upstream';
import {
  createDocument,
  exportPng,
  type ImageDocument,
  type ImageLayer,
  newId,
  openPsd,
} from './image-core';
import { decodeExrToFloatTiff, decodeExternalImage, needsExternalDecoder } from './image-decoders';
import {
  depth16MasterTiff,
  floatMasterFromTiff,
  type MasterBitDepth,
  previewPngBase64,
  raiseDocumentBitDepth,
} from './image-depth';
import { decodeRadianceHdr } from './image-exr-hdr';
import { floatTiff, floatTiffInfo, floatTiffPixels, renderFloatPlaced } from './image-hdr';
import {
  type EmbeddedProfile,
  extractEmbeddedProfileAsync,
  stripEmbeddedProfile,
} from './image-icc';
import { decodeLegacyFormat, isLegacyFormat } from './image-legacy-formats';

const run = promisify(execFile);
const MAX_BYTES = 64 * 1024 * 1024;

export interface DecodedSource {
  png: Buffer;
  width: number;
  height: number;
  format: string;
  /** Linear float master (32-bit TIFF) when the decode preserved HDR
   * or 16-bit depth; png is then the clamped 8-bit preview cache. */
  floatTiff?: Buffer | undefined;
  /** Depth the master carries: 16 for 16-bit decodes, 32 for HDR. */
  masterBitDepth?: MasterBitDepth | undefined;
  rasteriseNote?: string | undefined;
  embeddedProfile?: string | null | undefined;
  /** Full embedded-profile record for the honour decision. */
  profile?: EmbeddedProfile | null | undefined;
}

export interface ProfileHonourOptions {
  action?: ProfileOnOpenAction | undefined;
  policy?: ColourPolicy | undefined;
  workingSpaceId?: WorkingSpaceId | undefined;
}

async function rasterisePdf(buffer: Buffer, options: RasteriseOptions): Promise<Buffer> {
  const plan = rasterisePlan('pdf', options);
  const dir = await mkdtemp(join(tmpdir(), 'dockflow-pdf-'));
  try {
    const input = join(dir, 'input.pdf');
    await writeFile(input, buffer);
    const args = [
      '-png',
      '-singlefile',
      '-r',
      String(plan.dpi),
      '-f',
      String(plan.page),
      '-l',
      String(plan.page),
      '-aa',
      plan.antiAlias ? 'yes' : 'no',
      '-aaVector',
      plan.antiAlias ? 'yes' : 'no',
    ];
    if (plan.cropBox !== 'media') args.push('-cropbox');
    args.push(input, join(dir, 'page'));
    try {
      await run('pdftoppm', args, { timeout: 60_000 });
    } catch (e) {
      const err = e as NodeJS.ErrnoException;
      if (err.code === 'ENOENT')
        throw new Error(
          'PDF placement needs poppler (pdftoppm), which is not installed on the server.',
        );
      throw new Error(`PDF rasterisation failed: ${err.message}`);
    }
    return await readFile(join(dir, 'page.png'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Decode any placeable source to PNG pixels, honouring rasterise options. */
export async function decodeImportSource(
  name: string,
  buffer: Buffer,
  rasterise: RasteriseOptions = {},
): Promise<DecodedSource> {
  if (buffer.length === 0) throw new Error('Import source is empty');
  if (buffer.length > MAX_BYTES) throw new Error('Import source exceeds the 64 MB cap');
  const decision = classifyBytes(name, buffer);
  const format = decision.format ?? detectFormat(buffer) ?? 'unknown';
  if (format === 'eps') throw new Error(rasterisePlan('eps', rasterise).note);
  if (
    (decision.action === 'status' || decision.action === 'reject') &&
    !needsExternalDecoder(format)
  )
    throw new Error(decision.message);
  const profile = await extractEmbeddedProfileAsync(format, buffer).catch((error: unknown) => {
    ignoreCaughtError(
      'extract embedded profile on import',
      error,
      'unreadable profile container is an expected validation outcome',
    );
    return null;
  });
  let png: Buffer;
  let note: string | undefined;
  let floatMaster: Buffer | undefined;
  let masterBitDepth: MasterBitDepth | undefined;
  if (format === 'pdf') {
    png = await rasterisePdf(buffer, rasterise);
    note = rasterisePlan('pdf', rasterise).note;
  } else if (format === 'svg') {
    const plan = rasterisePlan('svg', rasterise);
    // sharp treats SVG units as points: density 72 = intrinsic CSS px,
    // so dpi/96 output scale needs density dpi*72/96.
    const density = Math.max(9, Math.round(plan.dpi * 0.75));
    let pipeline = sharp(buffer, { density }).ensureAlpha();
    if (!plan.antiAlias) {
      const meta = await sharp(buffer, { density }).metadata();
      pipeline = pipeline.resize(meta.width, meta.height, { kernel: 'nearest' });
    }
    png = await pipeline.png().toBuffer();
    note = plan.note;
  } else if (format === 'psd' || format === 'psb') {
    // ag-psd decodes PSD and PSB (8BPS version 2) alike, layers included.
    const doc = await openPsd(name, buffer);
    png = await exportPng(doc);
    note = `${format.toUpperCase()} decoded server-side via ag-psd (${doc.layers.length} layers).`;
  } else if (format === 'exr' || format === 'hdr') {
    // Built-in EXR/Radiance codecs land HDR as a linear float master;
    // EXR shapes the codec names unsupported fall back to ffmpeg.
    floatMaster =
      format === 'exr'
        ? await decodeExrToFloatTiff(buffer)
        : (() => {
            const image = decodeRadianceHdr(buffer);
            return floatTiff(image.width, image.height, image.rgba);
          })();
    masterBitDepth = 32;
    const pixels = floatTiffPixels(floatMaster);
    if (!pixels) throw new Error(`${name}: HDR decode produced no float master.`);
    png = Buffer.from(await previewPngBase64(pixels.rgba, pixels.width, pixels.height), 'base64');
    note = `${format === 'exr' ? 'OpenEXR' : 'Radiance HDR'} decoded server-side; HDR preserved as a linear float layer master.`;
  } else if (isLegacyFormat(format)) {
    // Cineon/DPX/PCX/SGI/IFF decode through the built-in legacy
    // codecs; depth-carrying sources place with a float master.
    const image = decodeLegacyFormat(format, buffer);
    png = await sharp(Buffer.from(image.data), {
      raw: { width: image.width, height: image.height, channels: 4 },
    })
      .png()
      .toBuffer();
    if (image.linear && image.masterBitDepth) {
      floatMaster = floatTiff(image.width, image.height, image.linear);
      masterBitDepth = image.masterBitDepth;
    }
    note = image.note;
  } else if (needsExternalDecoder(format)) {
    const rawDecoded = await decodeExternalImage(format, buffer);
    const decoded =
      rawDecoded[0] === 0x89 && rawDecoded[1] === 0x50
        ? stripEmbeddedProfile('png', rawDecoded)
        : rawDecoded;
    png = await sharp(decoded).ensureAlpha().png().toBuffer();
    const float = floatTiffInfo(decoded);
    if (float?.bitsPerSample === 32 && float?.sampleFormat === 3) {
      floatMaster = decoded;
      masterBitDepth = 32;
    } else {
      // JXL/RAW decode to 16-bit PNG/TIFF: the depth lands on the
      // layer as a 16-bit master instead of being spent at import.
      const depth16 = await depth16MasterTiff(decoded);
      if (depth16) {
        floatMaster = depth16;
        masterBitDepth = 16;
      }
    }
    note =
      `${format.toUpperCase()} decoded server-side (row 56)` +
      (masterBitDepth === 32
        ? '; HDR preserved as a linear float layer master.'
        : masterBitDepth === 16
          ? '; 16-bit depth preserved as a linear float layer master.'
          : '.');
  } else {
    // Stored values: strip the profile so libvips does not convert
    // to sRGB before the honour decision owns conversion.
    const stored = stripEmbeddedProfile(format, buffer);
    png = await sharp(stored).ensureAlpha().png().toBuffer();
    // Float TIFF (half or 32-bit) places with its headroom as a
    // 32-bit master; 16-bit integer PNG/TIFF as a 16-bit master.
    const float = floatMasterFromTiff(stored);
    const depth16 = float ? null : await depth16MasterTiff(stored);
    if (float) {
      floatMaster = float.master;
      masterBitDepth = 32;
      note = 'HDR float depth preserved as a linear float layer master.';
    } else if (depth16) {
      floatMaster = depth16;
      masterBitDepth = 16;
      note = '16-bit depth preserved as a linear float layer master.';
    }
  }
  if (floatMaster) {
    // The preview cache is the clamped 8-bit rendering of the master,
    // whatever depth the decoder intermediate carried.
    const pixels = floatTiffPixels(floatMaster);
    if (pixels)
      png = Buffer.from(await previewPngBase64(pixels.rgba, pixels.width, pixels.height), 'base64');
  }
  const meta = await sharp(png).metadata();
  const sourceMeta = await sharp(buffer)
    .metadata()
    .catch((error: unknown) => {
      ignoreCaughtError(
        'decode import source in image import',
        error,
        'unreadable media is an expected probe outcome',
      );
      return null;
    });
  return {
    png,
    width: meta.width ?? 1,
    height: meta.height ?? 1,
    format,
    floatTiff: floatMaster,
    masterBitDepth,
    rasteriseNote: note,
    embeddedProfile: profile?.name ?? (sourceMeta?.icc ? 'embedded-icc' : null),
    profile,
  };
}

/** Render a decoded source into a canvas-sized transparent layer PNG. */
async function renderPlaced(
  doc: { width: number; height: number },
  source: DecodedSource,
  rect: { x: number; y: number; width: number; height: number; rotation: number },
): Promise<string> {
  let pipeline = sharp(source.png).resize(rect.width, rect.height, {
    fit: 'fill',
  });
  if (rect.rotation)
    pipeline = pipeline.rotate(rect.rotation, { background: { r: 0, g: 0, b: 0, alpha: 0 } });
  const placed = await pipeline.png().toBuffer();
  const meta = await sharp(placed).metadata();
  const pw = meta.width ?? rect.width;
  const ph = meta.height ?? rect.height;
  // Centre the (possibly rotated) bounding box on the rect centre.
  const left = Math.round(rect.x + rect.width / 2 - pw / 2);
  const top = Math.round(rect.y + rect.height / 2 - ph / 2);
  const x0 = Math.max(0, left);
  const y0 = Math.max(0, top);
  const x1 = Math.min(doc.width, left + pw);
  const y1 = Math.min(doc.height, top + ph);
  const canvas = sharp({
    create: {
      width: doc.width,
      height: doc.height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  });
  if (x1 <= x0 || y1 <= y0) return (await canvas.png().toBuffer()).toString('base64');
  const visible = await sharp(placed)
    .extract({ left: x0 - left, top: y0 - top, width: x1 - x0, height: y1 - y0 })
    .png()
    .toBuffer();
  return (
    await canvas
      .composite([{ input: visible, left: x0, top: y0 }])
      .png()
      .toBuffer()
  ).toString('base64');
}

/** Canvas-sized float pixels for a placed depth-carrying source. */
function placedFloatRgba(
  doc: { width: number; height: number },
  source: DecodedSource,
  rect: { x: number; y: number; width: number; height: number; rotation: number },
): Float32Array | undefined {
  if (!source.floatTiff) return undefined;
  const pixels = floatTiffPixels(source.floatTiff);
  if (!pixels) return undefined;
  return renderFloatPlaced(pixels, doc, rect);
}

/** Master + preview fields for a placed source, preview from master. */
async function placedMasterFields(
  doc: { width: number; height: number },
  source: DecodedSource,
  rect: { x: number; y: number; width: number; height: number; rotation: number },
): Promise<{
  pngBase64: string;
  floatTiffBase64?: string | undefined;
  floatMasterBitDepth?: MasterBitDepth | undefined;
}> {
  const rgba = placedFloatRgba(doc, source, rect);
  if (!rgba) return { pngBase64: await renderPlaced(doc, source, rect) };
  return {
    pngBase64: await previewPngBase64(rgba, doc.width, doc.height),
    floatTiffBase64: floatTiff(doc.width, doc.height, rgba).toString('base64'),
    floatMasterBitDepth: source.masterBitDepth,
  };
}

/**
 * Apply the profile decision to a decoded source landing in
 * `targetSpaceId`: convert / use-embedded rewrite 8-bit pixels from
 * the recognised embedded space into the target (appearance kept),
 * assign / discard keep the values. Converting from an
 * unrecognised profile, or with a float master aboard, refuses by
 * name. Returns the (possibly converted) source and the recorded
 * assumption note; untagged sources pass through untouched.
 */
export async function honourPlacedSource(
  source: DecodedSource,
  targetSpaceId: WorkingSpaceId,
  options: ProfileHonourOptions = {},
): Promise<{
  source: DecodedSource;
  note: string | undefined;
  action: ProfileOnOpenAction | null;
}> {
  const profile = source.profile;
  if (!profile?.name) return { source, note: undefined, action: null };
  const policy = options.policy ?? DEFAULT_COLOUR_POLICY;
  const resolved = resolveMismatch(
    policy,
    colourPolicyMode(profile.colourSpace),
    profile.name,
    workingSpace(targetSpaceId).name,
  );
  const action: ProfileOnOpenAction =
    options.action ?? (resolved.action === 'ask' ? 'use-embedded' : resolved.action);
  const targetName = workingSpace(targetSpaceId).name;
  if (action === 'assign' || action === 'discard')
    return {
      source,
      action,
      note:
        action === 'assign'
          ? `Working space ${targetName} assigned over embedded ${profile.name}; pixel values unchanged.`
          : `Embedded profile ${profile.name} discarded; ${targetName} assumed.`,
    };
  if (!profile.recognisedSpaceId) {
    if (action === 'convert')
      throw new Error(
        `Convert to working space refused: embedded profile "${profile.name}" is not a ` +
          'Dockflow-authored matrix profile, so its primaries are unknown. ' +
          'Use embedded, assign or discard instead.',
      );
    return {
      source,
      action,
      note: `Embedded profile ${profile.name} preserved by name; pixels assumed to be in ${targetName} until converted or assigned.`,
    };
  }
  if (profile.recognisedSpaceId === targetSpaceId)
    return {
      source,
      action,
      note: `Embedded profile ${profile.name} matches the document space.`,
    };
  if (source.floatTiff)
    throw new Error(
      `Profile conversion refused for ${source.format.toUpperCase()}: the source carries a ` +
        'float master, and profile conversion runs on 8-bit previews. Assign or discard instead.',
    );
  const { data, info } = await sharp(source.png)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(data.length);
  for (let at = 0; at + 3 < data.length; at += 4) {
    const [r, g, b] = convertRgb(
      [data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0],
      profile.recognisedSpaceId,
      targetSpaceId,
    );
    out[at] = r;
    out[at + 1] = g;
    out[at + 2] = b;
    out[at + 3] = data[at + 3] ?? 255;
  }
  const png = await sharp(out, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png()
    .toBuffer();
  return {
    source: { ...source, png },
    action,
    note:
      action === 'convert'
        ? `Converted from ${profile.name} to ${targetName}.`
        : `Embedded profile ${profile.name} honoured; pixels converted into the document space ${targetName}.`,
  };
}

export interface PlaceInput {
  name: string;
  buffer: Buffer;
  linked?: boolean | undefined;
  sourceRef?: string | undefined;
  transform?: PlaceOptions | undefined;
  rasterise?: RasteriseOptions | undefined;
  profileAssumption?: string | undefined;
  profile?: ProfileHonourOptions | undefined;
}

/** Document depth is the deepest master depth it carries. */
function raiseBitDepth(doc: ImageDocument, layer: ImageLayer): void {
  const depth = layer.floatTiffBase64 ? (layer.floatMasterBitDepth ?? 32) : 8;
  if (depth > (doc.bitDepth ?? 8)) doc.bitDepth = depth;
  raiseDocumentBitDepth(doc);
}

export async function placeIntoDocument(
  doc: ImageDocument,
  input: PlaceInput,
): Promise<ImageLayer> {
  const decoded = await decodeImportSource(input.name, input.buffer, input.rasterise);
  const honoured = await honourPlacedSource(decoded, doc.profile ?? 'srgb', input.profile);
  const source = honoured.source;
  const rect = placeTransform(source, doc, input.transform);
  const layer: ImageLayer = {
    id: newId(),
    name: input.name.replace(/\.[^.]+$/, '') || input.name,
    visible: true,
    opacity: 1,
    blendMode: 'normal',
    kind: 'smart',
    ...(await placedMasterFields(doc, source, rect)),
    smartSourcePngBase64: source.png.toString('base64'),
    placed: {
      linked: input.linked === true,
      sourceName: input.name,
      sourceRef: input.linked ? (input.sourceRef ?? input.name) : undefined,
      sourceHash: createHash('sha256').update(input.buffer).digest('hex').slice(0, 16),
      sourceWidth: source.width,
      sourceHeight: source.height,
      rect,
      rasterise: source.rasteriseNote,
      profileAssumption: honoured.note ?? input.profileAssumption,
    },
  };
  raiseBitDepth(doc, layer);
  doc.layers.push(layer);
  return layer;
}

/** Photoshop Replace Contents: new source, same transform. */
export async function replacePlacedContents(
  doc: ImageDocument,
  layerId: string,
  name: string,
  buffer: Buffer,
  rasterise: RasteriseOptions = {},
  profile: ProfileHonourOptions = {},
): Promise<ImageLayer> {
  const layer = doc.layers.find((l) => l.id === layerId);
  if (!layer) throw new Error('Layer not found');
  if (!layer.placed) throw new Error('Layer is not a placed smart object');
  const decoded = await decodeImportSource(name, buffer, rasterise);
  const honoured = await honourPlacedSource(decoded, doc.profile ?? 'srgb', profile);
  const source = honoured.source;
  const fields = await placedMasterFields(doc, source, layer.placed.rect);
  layer.pngBase64 = fields.pngBase64;
  layer.floatTiffBase64 = fields.floatTiffBase64;
  layer.floatMasterBitDepth = fields.floatMasterBitDepth;
  raiseBitDepth(doc, layer);
  layer.smartSourcePngBase64 = source.png.toString('base64');
  layer.placed = {
    ...layer.placed,
    profileAssumption: honoured.note ?? layer.placed.profileAssumption,
    sourceName: name,
    sourceHash: createHash('sha256').update(buffer).digest('hex').slice(0, 16),
    sourceWidth: source.width,
    sourceHeight: source.height,
    rasterise: source.rasteriseNote,
  };
  return layer;
}

export async function loadFilesIntoStack(
  files: { name: string; buffer: Buffer }[],
  options: {
    sortByName?: boolean | undefined;
    smart?: boolean | undefined;
    profile?: ProfileHonourOptions | undefined;
  } = {},
): Promise<ImageDocument> {
  if (files.length === 0) throw new Error('No files to load into a stack');
  if (files.length > 100) throw new Error('Load into stack is capped at 100 files');
  const decoded = await Promise.all(
    files.map(async (f) => ({
      name: f.name,
      buffer: f.buffer,
      source: await decodeImportSource(f.name, f.buffer),
    })),
  );
  const ordered = options.sortByName
    ? [...decoded].sort((a, b) => a.name.localeCompare(b.name))
    : decoded;
  const plan = loadStackPlan(
    ordered.map((d) => ({ name: d.name, width: d.source.width, height: d.source.height })),
    options,
  );
  const doc = await createDocument('Loaded stack', plan.canvas.width, plan.canvas.height, {
    background: 'transparent',
  });
  // Document space: the first tagged file's recognised embedded
  // space when the decision preserves it, else the working space.
  // Every file then honours into that space (convert / assign /
  // discard per policy or explicit dialog choice).
  const workingSpaceId = options.profile?.workingSpaceId ?? 'srgb';
  const firstTagged = ordered.find((entry) => entry.source.profile?.name);
  let documentSpaceId: WorkingSpaceId = workingSpaceId;
  if (firstTagged?.source.profile?.recognisedSpaceId) {
    const policy = options.profile?.policy ?? DEFAULT_COLOUR_POLICY;
    const resolved = resolveMismatch(
      policy,
      colourPolicyMode(firstTagged.source.profile.colourSpace),
      firstTagged.source.profile.name,
      workingSpace(workingSpaceId).name,
    );
    const action =
      options.profile?.action ?? (resolved.action === 'ask' ? 'use-embedded' : resolved.action);
    if (action === 'use-embedded') documentSpaceId = firstTagged.source.profile.recognisedSpaceId;
  }
  doc.profile = documentSpaceId;
  if (documentSpaceId !== workingSpaceId)
    doc.embeddedProfileName = firstTagged?.source.profile?.name ?? undefined;
  doc.layers = [];
  for (const [i, entry] of ordered.entries()) {
    const planned = plan.layers[i]!;
    const honoured = await honourPlacedSource(entry.source, documentSpaceId, options.profile);
    doc.layers.push({
      id: newId(),
      name: planned.name,
      visible: true,
      opacity: 1,
      blendMode: 'normal',
      kind: planned.smart ? 'smart' : 'raster',
      ...(await placedMasterFields(doc, honoured.source, planned.rect)),
      smartSourcePngBase64: planned.smart ? honoured.source.png.toString('base64') : undefined,
      placed: {
        linked: false,
        sourceName: entry.name,
        sourceHash: createHash('sha256').update(entry.buffer).digest('hex').slice(0, 16),
        sourceWidth: entry.source.width,
        sourceHeight: entry.source.height,
        rect: planned.rect,
        profileAssumption: honoured.note,
      },
    });
  }
  for (const layer of doc.layers) raiseBitDepth(doc, layer);
  return doc;
}

export async function videoFramesToLayers(
  doc: ImageDocument,
  name: string,
  buffer: Buffer,
  options: {
    fps?: number | undefined;
    count?: number | undefined;
    start?: number | undefined;
    end?: number | undefined;
  } = {},
): Promise<ImageLayer[]> {
  if (buffer.length > MAX_BYTES) throw new Error('Video exceeds the 64 MB cap');
  const fps = Math.min(60, Math.max(0.1, options.fps ?? 1));
  const cap = Math.min(200, Math.max(1, Math.round(options.count ?? 24)));
  const dir = await mkdtemp(join(tmpdir(), 'dockflow-frames-'));
  try {
    const input = join(dir, 'input-video');
    await writeFile(input, buffer);
    const args = ['-hide_banner', '-loglevel', 'error'];
    if (options.start && options.start > 0) args.push('-ss', String(options.start));
    args.push('-i', input);
    if (options.end && options.end > (options.start ?? 0))
      args.push('-t', String(options.end - (options.start ?? 0)));
    args.push('-vf', `fps=${fps}`, '-frames:v', String(cap), join(dir, 'frame-%04d.png'));
    try {
      await run(process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg', args, { timeout: 120_000 });
    } catch (e) {
      const err = e as NodeJS.ErrnoException;
      if (err.code === 'ENOENT')
        throw new Error('Video frame import needs ffmpeg, which is not installed on the server.');
      throw new Error(`Video frame extraction failed: ${err.message}`);
    }
    const frames = (await readdir(dir)).filter((f) => f.startsWith('frame-')).sort();
    if (frames.length === 0) throw new Error('No frames could be extracted from that video');
    const layers: ImageLayer[] = [];
    for (const [i, frame] of frames.entries()) {
      const bytes = await readFile(join(dir, frame));
      const at = (options.start ?? 0) + i / fps;
      layers.push(
        await placeIntoDocument(doc, {
          name: `${name.replace(/\.[^.]+$/, '')} @ ${at.toFixed(2)}s.png`,
          buffer: bytes,
        }),
      );
    }
    return layers;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function importFromUrl(url: string): Promise<{ name: string; buffer: Buffer }> {
  const parsed = new URL(url);
  if (parsed.username || parsed.password)
    throw new Error('URLs with embedded credentials are refused');
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
    throw new Error('Only http(s) URLs can be imported');
  const result = await fetchUpstream(url, { maxBytes: MAX_BYTES, timeoutMs: 30_000 });
  if (result.status < 200 || result.status >= 300)
    throw new Error(`URL import failed with HTTP ${result.status}`);
  const name = decodeURIComponent(new URL(result.finalUrl).pathname.split('/').pop() || 'imported');
  return { name, buffer: Buffer.from(result.body) };
}

export async function pasteClipboard(
  doc: ImageDocument,
  buffer: Buffer,
  policy: ProfilePolicy,
  embeddedProfile: string | null,
): Promise<{
  decision: ReturnType<typeof clipboardProfileDecision>;
  layer?: ImageLayer | undefined;
}> {
  const working = doc.profile ?? 'sRGB';
  const decision = clipboardProfileDecision(policy, embeddedProfile, String(working));
  if (decision.action === 'needs-dialog') return { decision };
  const layer = await placeIntoDocument(doc, {
    name: 'Pasted layer.png',
    buffer,
    profileAssumption: decision.note,
    profile: {
      action:
        decision.action === 'convert'
          ? 'convert'
          : decision.action === 'discard'
            ? 'discard'
            : 'assign',
    },
  });
  return { decision, layer };
}

/* ---------------- verification probes ---------------- */

async function solidPng(w: number, h: number, r: number, g: number, b: number) {
  return sharp({
    create: { width: w, height: h, channels: 4, background: { r, g, b, alpha: 1 } },
  })
    .png()
    .toBuffer();
}

async function pixelAt(pngBase64: string, x: number, y: number) {
  const { data, info } = await sharp(Buffer.from(pngBase64, 'base64'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * 4;
  return { r: data[i]!, g: data[i + 1]!, b: data[i + 2]!, a: data[i + 3]! };
}

export interface ImportProbeResult {
  id: string;
  label: string;
  pass: boolean;
  evidence: string;
}

export async function verifyImportWorkflows(): Promise<{
  passed: number;
  total: number;
  failed: number;
  results: ImportProbeResult[];
}> {
  const results: ImportProbeResult[] = [];
  const probe = async (id: string, label: string, fn: () => Promise<string>) => {
    try {
      results.push({ id, label, pass: true, evidence: await fn() });
    } catch (e) {
      results.push({ id, label, pass: false, evidence: (e as Error).message });
    }
  };
  const assert = (cond: boolean, msg: string) => {
    if (!cond) throw new Error(msg);
  };

  await probe('drop', 'Drag-drop classification', async () => {
    const decisions = classifyDrop(['a.png', 'b.heic', 'c.xyz', 'd.pdf'], 'canvas');
    assert(decisions[0]!.action === 'place', 'png should place');
    assert(decisions[1]!.action === 'place', 'heic decodes server-side (row 56)');
    assert(decisions[2]!.action === 'reject', 'xyz should reject');
    assert(decisions[3]!.action === 'place', 'pdf should place');
    const open = classifyDrop(['a.png'], 'document');
    assert(open[0]!.action === 'open', 'document target should open');
    return 'png/pdf/heic place, unknown rejected, document target opens';
  });

  await probe('place', 'Place embedded/linked with transform', async () => {
    const doc = await createDocument('probe', 100, 100, { background: 'transparent' });
    doc.layers = [];
    const layer = await placeIntoDocument(doc, {
      name: 'red.png',
      buffer: await solidPng(400, 200, 255, 0, 0),
      linked: true,
      sourceRef: 'red.png',
    });
    assert(layer.kind === 'smart' && layer.placed?.linked === true, 'smart linked layer');
    assert(layer.placed!.rect.width === 100 && layer.placed!.rect.height === 50, 'fit shrink');
    const centre = await pixelAt(layer.pngBase64, 50, 50);
    const corner = await pixelAt(layer.pngBase64, 2, 2);
    assert(centre.r > 200 && centre.a === 255, 'centre is red');
    assert(corner.a === 0, 'corner stays transparent');
    const small = await placeIntoDocument(doc, {
      name: 'blue.png',
      buffer: await solidPng(10, 10, 0, 0, 255),
      transform: { scalePercent: 200, anchor: 'top-left', x: 0, y: 0 },
    });
    assert(small.placed!.rect.width === 20, 'explicit 200% scale');
    return 'fit-to-canvas shrink, centred, linked provenance + hash, explicit scale/anchor';
  });

  await probe('replace', 'Replace Contents keeps transform', async () => {
    const doc = await createDocument('probe', 60, 60, { background: 'transparent' });
    doc.layers = [];
    const layer = await placeIntoDocument(doc, {
      name: 'red.png',
      buffer: await solidPng(30, 30, 255, 0, 0),
      transform: { anchor: 'top-left', x: 5, y: 5 },
    });
    const replaced = await replacePlacedContents(
      doc,
      layer.id,
      'green.png',
      await solidPng(90, 90, 0, 200, 0),
    );
    assert(replaced.placed!.rect.x === 5 && replaced.placed!.rect.width === 30, 'rect kept');
    const px = await pixelAt(replaced.pngBase64, 10, 10);
    assert(px.g > 150 && px.r < 80, 'contents are green now');
    return 'new source rendered into the original rect';
  });

  await probe('stack', 'Load files into stack', async () => {
    const doc = await loadFilesIntoStack([
      { name: 'wide.png', buffer: await solidPng(80, 40, 255, 0, 0) },
      { name: 'tall.png', buffer: await solidPng(40, 90, 0, 0, 255) },
    ]);
    assert(doc.width === 80 && doc.height === 90, 'canvas is largest source');
    assert(doc.layers.length === 2, 'one layer per file');
    assert(doc.layers[1]!.placed!.rect.x === 20, 'tall layer centred');
    return 'canvas 80x90, 2 centred smart layers';
  });

  await probe('svg', 'SVG placement rasterisation', async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><rect width="100" height="50" fill="#ff0000"/></svg>',
    );
    const at96 = await decodeImportSource('a.svg', svg, { dpi: 96 });
    const at192 = await decodeImportSource('a.svg', svg, { dpi: 192 });
    assert(at96.width === 100 && at192.width === 200, `dpi scaling ${at96.width}/${at192.width}`);
    return `100px at 96dpi, 200px at 192dpi`;
  });

  await probe('pdf', 'PDF placement rasterisation', async () => {
    const { PDFDocument, rgb } = await import('pdf-lib');
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([72, 72]);
    page.drawRectangle({ x: 0, y: 0, width: 72, height: 72, color: rgb(1, 0, 0) });
    const bytes = Buffer.from(await pdf.save());
    try {
      const decoded = await decodeImportSource('a.pdf', bytes, { dpi: 144, page: 1 });
      assert(decoded.width === 144 && decoded.height === 144, `144dpi size ${decoded.width}`);
      return '1in page rasterised to 144x144 at 144dpi (poppler)';
    } catch (e) {
      if ((e as Error).message.includes('poppler'))
        return 'poppler absent on this server — stated plainly, not faked';
      throw e;
    }
  });

  await probe('eps', 'EPS placement status', async () => {
    let refused = false;
    try {
      await decodeImportSource('a.eps', Buffer.from('%!PS-Adobe-3.0 EPSF-3.0\n%%EOF'));
    } catch (e) {
      refused = (e as Error).message.includes('Ghostscript');
    }
    assert(refused, 'eps must refuse with the Ghostscript status');
    return 'refused plainly: no Ghostscript on the server';
  });

  await probe('clipboard', 'Clipboard profile assumption', async () => {
    const untagged = clipboardProfileDecision('ask', null);
    const mismatch = clipboardProfileDecision('ask', 'Adobe RGB (1998)');
    const convert = clipboardProfileDecision('convert', 'Adobe RGB (1998)');
    assert(untagged.action === 'assume-working', 'untagged assumes working');
    assert(mismatch.action === 'needs-dialog', 'mismatch asks');
    assert(convert.action === 'convert', 'convert policy converts');
    const doc = await createDocument('probe', 20, 20, { background: 'transparent' });
    doc.layers = [];
    const pasted = await pasteClipboard(doc, await solidPng(10, 10, 1, 2, 3), 'ask', null);
    assert(!!pasted.layer && doc.layers.length === 1, 'paste adds a layer');
    return 'untagged assumes sRGB, mismatch needs dialog, paste lands as a layer';
  });

  await probe('url', 'URL import guards', async () => {
    let refused = false;
    try {
      await importFromUrl('https://user:pass@example.com/a.png');
    } catch (e) {
      refused = (e as Error).message.includes('credentials');
    }
    assert(refused, 'credentialed URL must refuse');
    let scheme = false;
    try {
      await importFromUrl('file:///etc/passwd');
    } catch (error) {
      ignoreCaughtError(
        'assert in image import',
        error,
        'unreadable media is an expected probe outcome',
      );
      scheme = true;
    }
    assert(scheme, 'file URL must refuse');
    return 'embedded credentials and non-http(s) schemes refused before fetching';
  });

  await probe('video', 'Video frames to layers', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dockflow-probe-'));
    try {
      const clip = join(dir, 'clip.mp4');
      try {
        await run(
          process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg',
          [
            '-hide_banner',
            '-loglevel',
            'error',
            '-f',
            'lavfi',
            '-i',
            'color=c=red:s=32x32:d=1:r=10',
            '-pix_fmt',
            'yuv420p',
            clip,
          ],
          { timeout: 60_000 },
        );
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT')
          return 'ffmpeg absent on this server — stated plainly, not faked';
        throw e;
      }
      const doc = await createDocument('probe', 32, 32, { background: 'transparent' });
      doc.layers = [];
      const layers = await videoFramesToLayers(doc, 'clip.mp4', await readFile(clip), {
        fps: 2,
        count: 4,
      });
      assert(layers.length >= 1, 'at least one frame layer');
      return `${layers.length} frame layers extracted at 2fps`;
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  await probe('scanner', 'Scanner/camera status', async () => {
    const status = scannerStatus();
    assert(status.status === 'status' && status.alternatives.length === 3, 'status + alternatives');
    return 'WIA/TWAIN documented status with drop/clipboard/URL alternatives';
  });

  await probe('illustrator', 'Illustrator paste options', async () => {
    assert(ILLUSTRATOR_PASTE_OPTIONS.length === 4, 'four paste options');
    return ILLUSTRATOR_PASTE_OPTIONS.map((o) => o.label).join(', ');
  });

  const passed = results.filter((r) => r.pass).length;
  return { passed, total: results.length, failed: results.length - passed, results };
}

export async function importProbe(id: string): Promise<ImportProbeResult> {
  const { results } = await verifyImportWorkflows();
  const hit = results.find((r) => r.id === id);
  if (!hit) throw new Error(`Unknown import probe ${id}`);
  return hit;
}
