/**
 * Image slice 35 (§1): server generators & asset export engine.
 * Encodes layer/artboard/comp/composite exports over the server
 * composite of record, writes assets through the shared
 * workspace-path guard (custom folders) or beside the account's
 * documents (default `<doc>-assets`), remembers Quick Export
 * settings + per-document generator state, and runs batches on the
 * slice-15 background job queue. Pure rules: plugins/image/functions/image-generators.ts.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { deflateSync } from 'node:zlib';
import {
  buildIccProfile,
  convertRgb,
  embedJpegIcc,
  embedPngIcc,
  stripJpegIcc,
  stripPngIcc,
  workingSpace,
} from '@dockflow/plugin-image/functions/image-colour';
import {
  applyGeneratorHooks,
  assetRelativePath,
  DEFAULT_EXPORT_SETTINGS,
  defaultAssetsFolder,
  type ExportSettings,
  exportFileName,
  type GeneratorHook,
  normalizeExportSettings,
  normalizeGeneratorHook,
  planGeneratorAssets,
  sanitizeExportBase,
  staleAssets,
} from '@dockflow/plugin-image/functions/image-generators';
import {
  applyMetadataPolicy,
  embedJpegMetadata,
  embedPngMetadata,
  stripJpegMetadata,
  stripPngMetadata,
} from '@dockflow/plugin-image/functions/image-metadata';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { assertWorkspacePathAllowed } from './assert-workspace-path-allowed';
import { compositeRaw, type ImageDocument } from './image-core';
import { queueBackgroundTask } from './image-engine';
import { documentFileInfo } from './image-metadata';
import { resolveWorkspacePath } from './resolve-workspace-path';

// ------------------------------------------------------------- account state

export interface GeneratorDocumentState {
  enabled: boolean;
  folder?: string | undefined;
  lastRunAt?: string | undefined;
  lastAssets: string[];
}

export interface GeneratorAccountState {
  documents: Record<string, GeneratorDocumentState>;
  quickExport: ExportSettings & { location: 'assets-folder' | 'document-folder' | 'custom' };
  hooks: GeneratorHook[];
}

const defaultState = (): GeneratorAccountState => ({
  documents: {},
  quickExport: { ...DEFAULT_EXPORT_SETTINGS, location: 'assets-folder' },
  hooks: [],
});

export async function loadGeneratorState(accountDir: string): Promise<GeneratorAccountState> {
  try {
    const raw = JSON.parse(
      await readFile(join(accountDir, '_generators.json'), 'utf8'),
    ) as Partial<GeneratorAccountState>;
    const base = defaultState();
    return {
      documents: raw.documents && typeof raw.documents === 'object' ? raw.documents : {},
      quickExport: {
        ...normalizeExportSettings(raw.quickExport),
        format: raw.quickExport?.format === 'jpeg' ? 'jpeg' : 'png',
        location:
          raw.quickExport?.location === 'document-folder' || raw.quickExport?.location === 'custom'
            ? raw.quickExport.location
            : 'assets-folder',
      },
      hooks: Array.isArray(raw.hooks)
        ? raw.hooks
            .map(normalizeGeneratorHook)
            .filter((hook): hook is GeneratorHook => hook !== null)
        : base.hooks,
    };
  } catch {
    return defaultState();
  }
}

export async function saveGeneratorState(
  accountDir: string,
  state: GeneratorAccountState,
): Promise<GeneratorAccountState> {
  await mkdir(accountDir, { recursive: true });
  await writeFile(join(accountDir, '_generators.json'), JSON.stringify(state, null, 2));
  return state;
}

export function documentGeneratorState(
  state: GeneratorAccountState,
  doc: ImageDocument,
): GeneratorDocumentState & { folderName: string } {
  const entry = state.documents[doc.id] ?? { enabled: false, lastAssets: [] };
  return { ...entry, folderName: entry.folder ?? defaultAssetsFolder(doc.name) };
}

// ------------------------------------------------------------------ encoding

interface RawImage {
  data: Buffer;
  width: number;
  height: number;
}

const matteRgb = (matte: string) => ({
  r: parseInt(matte.slice(1, 3), 16),
  g: parseInt(matte.slice(3, 5), 16),
  b: parseInt(matte.slice(5, 7), 16),
});

function convertColourSpace(raw: RawImage, from: string, to: string): RawImage {
  if (from === to) return raw;
  const data = Buffer.from(raw.data);
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const [r, g, b] = convertRgb([data[i]!, data[i + 1]!, data[i + 2]!], from, to);
    data[i] = Math.round(Math.min(255, Math.max(0, r)));
    data[i + 1] = Math.round(Math.min(255, Math.max(0, g)));
    data[i + 2] = Math.round(Math.min(255, Math.max(0, b)));
  }
  return { ...raw, data };
}

/** Encode one raw image with Export As settings. SVG is a stated
 * status error (no vectoriser), never a raster wrapped in SVG. */
export async function encodeExport(
  doc: ImageDocument,
  rawInput: RawImage,
  settingsInput: Partial<ExportSettings>,
  options: { pngDepth?: 8 | 24 | 32 | undefined } = {},
): Promise<{ buffer: Buffer; width: number; height: number; format: string }> {
  const settings = normalizeExportSettings(settingsInput);
  if (settings.format === 'svg')
    throw new Error('SVG export is status-only: no vectoriser is available yet');
  let raw = convertColourSpace(rawInput, doc.profile ?? 'srgb', settings.colourSpace);
  if (settings.trim) {
    try {
      const trimmed = await sharp(raw.data, {
        raw: { width: raw.width, height: raw.height, channels: 4 },
      })
        .trim()
        .raw()
        .toBuffer({ resolveWithObject: true });
      raw = { data: trimmed.data, width: trimmed.info.width, height: trimmed.info.height };
    } catch {
      // A uniform image trims to nothing; keep the full frame.
    }
  }
  const width = Math.max(1, Math.round(raw.width * settings.scale));
  const height = Math.max(1, Math.round(raw.height * settings.scale));
  let pipeline = sharp(raw.data, { raw: { width: raw.width, height: raw.height, channels: 4 } });
  if (settings.scale !== 1) pipeline = pipeline.resize(width, height);
  const flatten = settings.format === 'jpeg' || !settings.transparency;
  if (flatten) pipeline = pipeline.flatten({ background: matteRgb(settings.matte) });
  let encoded: Buffer;
  if (settings.format === 'jpeg')
    encoded = await pipeline.jpeg({ quality: settings.quality }).toBuffer();
  else if (settings.format === 'gif') encoded = await pipeline.gif({ colours: 256 }).toBuffer();
  else
    encoded = await pipeline
      .png(
        options.pngDepth === 8
          ? { palette: true, colours: 256, quality: settings.quality }
          : { compressionLevel: 9 },
      )
      .toBuffer();
  if (settings.format === 'png' || settings.format === 'jpeg') {
    let bytes: Uint8Array = new Uint8Array(encoded);
    const info = applyMetadataPolicy(documentFileInfo(doc), settings.metadata);
    bytes =
      settings.metadata === 'none'
        ? settings.format === 'jpeg'
          ? stripJpegMetadata(bytes)
          : stripPngMetadata(bytes)
        : settings.format === 'jpeg'
          ? embedJpegMetadata(bytes, info)
          : embedPngMetadata(bytes, info);
    if (settings.embedProfile) {
      const profile = buildIccProfile(settings.colourSpace);
      bytes =
        settings.format === 'jpeg'
          ? embedJpegIcc(bytes, profile)
          : embedPngIcc(
              bytes,
              workingSpace(settings.colourSpace).name,
              new Uint8Array(deflateSync(profile)),
            );
    } else {
      bytes = settings.format === 'jpeg' ? stripJpegIcc(bytes) : stripPngIcc(bytes);
    }
    encoded = Buffer.from(bytes);
  }
  return { buffer: encoded, width, height, format: settings.format };
}

async function layerRaw(doc: ImageDocument, layerId: string): Promise<RawImage> {
  const layer = doc.layers.find((item) => item.id === layerId);
  if (!layer) throw new Error(`Layer not found: ${layerId}`);
  // The layer alone, as authored (visibility/opacity honoured), so
  // masks, styles, adjustment and smart filters compose as in the
  // full document.
  return compositeRaw({ ...doc, layers: [{ ...layer, visible: true }] });
}

async function compRaw(doc: ImageDocument, compId: string): Promise<RawImage> {
  const comp = (doc.comps ?? []).find((item) => item.id === compId);
  if (!comp) throw new Error(`Layer comp not found: ${compId}`);
  return compositeRaw({
    ...doc,
    layers: doc.layers.map((layer) => {
      const state = comp.state[layer.id];
      return state ? { ...layer, visible: state.visible, opacity: state.opacity } : layer;
    }),
  });
}

async function artboardRaw(
  doc: ImageDocument,
  artboard: { x: number; y: number; width: number; height: number },
): Promise<RawImage> {
  const raw = await compositeRaw(doc);
  const left = Math.min(Math.max(0, Math.round(artboard.x)), Math.max(0, doc.width - 1));
  const top = Math.min(Math.max(0, Math.round(artboard.y)), Math.max(0, doc.height - 1));
  const width = Math.max(1, Math.min(Math.round(artboard.width), doc.width - left));
  const height = Math.max(1, Math.min(Math.round(artboard.height), doc.height - top));
  const cropped = await sharp(raw.data, {
    raw: { width: raw.width, height: raw.height, channels: 4 },
  })
    .extract({ left, top, width, height })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: cropped.data, width: cropped.info.width, height: cropped.info.height };
}

// ------------------------------------------------------------------- writing

export interface ExportFileResult {
  path: string;
  bytes: number;
  width: number;
  height: number;
  format: string;
}

export interface ExportBatchResult {
  files: ExportFileResult[];
  errors: { path: string; error: string }[];
  folder: string;
}

/** Resolve the output directory: a custom folder is workspace-
 * relative and goes through the shared guard (requested + symlink-
 * resolved); the default lives beside the account's documents. */
async function outputDir(
  accountDir: string,
  doc: ImageDocument,
  folder: string | undefined,
): Promise<{ abs: string; label: string }> {
  if (folder) {
    const resolved = resolveWorkspacePath(folder);
    await assertWorkspacePathAllowed(resolved.abs);
    return { abs: resolved.abs, label: resolved.rel };
  }
  const name = defaultAssetsFolder(doc.name);
  return { abs: join(accountDir, name), label: name };
}

async function writeAsset(dirAbs: string, relativePath: string, buffer: Buffer): Promise<void> {
  const target = join(dirAbs, ...relativePath.split('/'));
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, buffer);
}

interface BatchItem {
  relativePath: string;
  settings: ExportSettings;
  pngDepth?: 8 | 24 | 32 | undefined;
  raw: () => Promise<RawImage>;
}

async function runBatch(
  accountDir: string,
  doc: ImageDocument,
  folder: string | undefined,
  items: BatchItem[],
  control?: { cancelled: () => boolean; progress: (value: number) => void },
): Promise<ExportBatchResult> {
  const dir = await outputDir(accountDir, doc, folder);
  const files: ExportFileResult[] = [];
  const errors: { path: string; error: string }[] = [];
  for (const [index, item] of items.entries()) {
    if (control?.cancelled()) {
      errors.push({ path: item.relativePath, error: 'Cancelled' });
      continue;
    }
    try {
      const encoded = await encodeExport(doc, await item.raw(), item.settings, {
        pngDepth: item.pngDepth,
      });
      await writeAsset(dir.abs, item.relativePath, encoded.buffer);
      files.push({
        path: item.relativePath,
        bytes: encoded.buffer.length,
        width: encoded.width,
        height: encoded.height,
        format: encoded.format,
      });
    } catch (error) {
      errors.push({
        path: item.relativePath,
        error: error instanceof Error ? error.message : String(error),
      });
    }
    control?.progress((index + 1) / Math.max(1, items.length));
  }
  return { files, errors, folder: dir.label };
}

/** Queue a batch on the background job queue; returns the job plus
 * the synchronous plan so callers can show what will be written. */
function queueBatch(
  accountDir: string,
  doc: ImageDocument,
  label: string,
  folder: string | undefined,
  items: BatchItem[],
) {
  const job = queueBackgroundTask(doc, label, (control) =>
    runBatch(accountDir, doc, folder, items, control),
  );
  return { job, planned: items.map((item) => item.relativePath) };
}

// ---------------------------------------------------------------- operations

export function generatorPlan(doc: ImageDocument, includeHidden = false) {
  return planGeneratorAssets(doc.layers, { includeHidden });
}

/** Run generators now (the debounced auto-export entry point):
 * colliding assets are reported, stale paths are listed, nothing
 * is deleted. */
export async function runGenerators(
  accountDir: string,
  doc: ImageDocument,
  options: {
    folder?: string | undefined;
    includeHidden?: boolean | undefined;
    queue?: boolean | undefined;
  } = {},
) {
  const state = await loadGeneratorState(accountDir);
  const entry = documentGeneratorState(state, doc);
  const plan = generatorPlan(doc, options.includeHidden);
  const items: BatchItem[] = [];
  const errors: { path: string; error: string }[] = [];
  for (const asset of plan.assets) {
    if (asset.conflictWith) {
      errors.push({
        path: asset.relativePath,
        error: `Path collision with layer "${asset.conflictWith}"; not written`,
      });
      continue;
    }
    const settings = applyGeneratorHooks(
      normalizeExportSettings({
        format: asset.format,
        scale: asset.scale,
        quality: asset.quality ?? 90,
      }),
      state.hooks,
    );
    if (!settings) {
      errors.push({ path: asset.relativePath, error: 'Skipped by a generator pipeline hook' });
      continue;
    }
    items.push({
      relativePath: assetRelativePath(asset, settings.suffix),
      settings,
      pngDepth: asset.pngDepth,
      raw: () => layerRaw(doc, asset.layerId),
    });
  }
  const folder = options.folder ?? entry.folder;
  const stale = staleAssets(
    entry.lastAssets,
    plan.assets.map((asset) => asset.relativePath),
  );
  if (options.queue) {
    const queued = queueBatch(accountDir, doc, `Generators: ${doc.name}`, folder, items);
    return { ...queued, diagnostics: plan.diagnostics, stale, errors, enabled: entry.enabled };
  }
  const result = await runBatch(accountDir, doc, folder, items);
  const next = await loadGeneratorState(accountDir);
  next.documents[doc.id] = {
    enabled: entry.enabled,
    folder: entry.folder,
    lastRunAt: new Date().toISOString(),
    lastAssets: result.files.map((file) => file.path),
  };
  await saveGeneratorState(accountDir, next);
  return {
    ...result,
    errors: [...errors, ...result.errors],
    diagnostics: plan.diagnostics,
    stale,
    enabled: entry.enabled,
  };
}

export async function exportLayersToFiles(
  accountDir: string,
  doc: ImageDocument,
  settingsInput: Partial<ExportSettings>,
  options: {
    folder?: string | undefined;
    includeHidden?: boolean | undefined;
    queue?: boolean | undefined;
  } = {},
) {
  const settings = normalizeExportSettings(settingsInput);
  const layers = doc.layers.filter((layer) => options.includeHidden || layer.visible);
  const items: BatchItem[] = layers.map((layer) => ({
    relativePath: exportFileName(layer.name, settings),
    settings,
    raw: () => layerRaw(doc, layer.id),
  }));
  if (options.queue)
    return queueBatch(accountDir, doc, `Export layers: ${doc.name}`, options.folder, items);
  return runBatch(accountDir, doc, options.folder, items);
}

async function exportToPdf(
  doc: ImageDocument,
  pages: { name: string; raw: () => Promise<RawImage> }[],
): Promise<{ name: string; bytes: number; pages: number; base64: string }> {
  const pdf = await PDFDocument.create();
  for (const page of pages) {
    const raw = await page.raw();
    const jpeg = await sharp(raw.data, {
      raw: { width: raw.width, height: raw.height, channels: 4 },
    })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 92 })
      .toBuffer();
    const image = await pdf.embedJpg(jpeg);
    const dpi = doc.resolution ?? 72;
    const width = (raw.width / dpi) * 72;
    const height = (raw.height / dpi) * 72;
    pdf.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
  }
  pdf.setTitle(doc.name);
  pdf.setProducer('Dockflow Image');
  const bytes = Buffer.from(await pdf.save());
  return {
    name: `${sanitizeExportBase(doc.name) || 'export'}.pdf`,
    bytes: bytes.length,
    pages: pages.length,
    base64: bytes.toString('base64'),
  };
}

export async function exportArtboards(
  accountDir: string,
  doc: ImageDocument,
  settingsInput: Partial<ExportSettings>,
  options: {
    folder?: string | undefined;
    toPdf?: boolean | undefined;
    queue?: boolean | undefined;
  } = {},
) {
  const artboards = doc.artboards ?? [];
  if (!artboards.length) throw new Error('This document has no artboards');
  if (options.toPdf)
    return exportToPdf(
      doc,
      artboards.map((artboard) => ({ name: artboard.name, raw: () => artboardRaw(doc, artboard) })),
    );
  const settings = normalizeExportSettings(settingsInput);
  const items: BatchItem[] = artboards.map((artboard) => ({
    relativePath: exportFileName(artboard.name, settings),
    settings,
    raw: () => artboardRaw(doc, artboard),
  }));
  if (options.queue)
    return queueBatch(accountDir, doc, `Export artboards: ${doc.name}`, options.folder, items);
  return runBatch(accountDir, doc, options.folder, items);
}

export async function exportLayerComps(
  accountDir: string,
  doc: ImageDocument,
  settingsInput: Partial<ExportSettings>,
  options: {
    folder?: string | undefined;
    toPdf?: boolean | undefined;
    queue?: boolean | undefined;
  } = {},
) {
  const comps = doc.comps ?? [];
  if (!comps.length) throw new Error('This document has no layer comps');
  if (options.toPdf)
    return exportToPdf(
      doc,
      comps.map((comp) => ({ name: comp.name, raw: () => compRaw(doc, comp.id) })),
    );
  const settings = normalizeExportSettings(settingsInput);
  const items: BatchItem[] = comps.map((comp) => ({
    relativePath: exportFileName(comp.name, settings),
    settings,
    raw: () => compRaw(doc, comp.id),
  }));
  if (options.queue)
    return queueBatch(accountDir, doc, `Export layer comps: ${doc.name}`, options.folder, items);
  return runBatch(accountDir, doc, options.folder, items);
}

/** Quick Export: remembered PNG/JPEG settings + location preference;
 * passing settings updates the remembered ones. */
export async function quickExport(
  accountDir: string,
  doc: ImageDocument,
  input: Partial<ExportSettings> & {
    location?: 'assets-folder' | 'document-folder' | 'custom' | undefined;
    folder?: string | undefined;
  } = {},
) {
  const state = await loadGeneratorState(accountDir);
  const remembered = {
    ...normalizeExportSettings({ ...state.quickExport, ...input }),
    format:
      (input.format ?? state.quickExport.format) === 'jpeg' ? ('jpeg' as const) : ('png' as const),
    location: input.location ?? state.quickExport.location,
  };
  state.quickExport = remembered;
  await saveGeneratorState(accountDir, state);
  const folder =
    remembered.location === 'custom'
      ? input.folder
      : remembered.location === 'document-folder'
        ? undefined
        : documentGeneratorState(state, doc).folder;
  const result = await runBatch(accountDir, doc, folder, [
    {
      relativePath: exportFileName(doc.name, remembered),
      settings: remembered,
      raw: () => compositeRaw(doc),
    },
  ]);
  return { ...result, settings: remembered };
}

/** Export As for the composite, one layer, or one artboard.
 * Returns the encoded file inline (download) with its file name. */
export async function exportAs(
  doc: ImageDocument,
  settingsInput: Partial<ExportSettings>,
  target: { layerId?: string | undefined; artboardId?: string | undefined } = {},
) {
  const settings = normalizeExportSettings(settingsInput);
  let raw: RawImage;
  let baseName = doc.name;
  if (target.layerId) {
    raw = await layerRaw(doc, target.layerId);
    baseName = doc.layers.find((layer) => layer.id === target.layerId)?.name ?? doc.name;
  } else if (target.artboardId) {
    const artboard = (doc.artboards ?? []).find((item) => item.id === target.artboardId);
    if (!artboard) throw new Error(`Artboard not found: ${target.artboardId}`);
    raw = await artboardRaw(doc, artboard);
    baseName = artboard.name;
  } else {
    raw = await compositeRaw(doc);
  }
  const encoded = await encodeExport(doc, raw, settings);
  return {
    name: exportFileName(baseName, settings),
    format: encoded.format,
    width: encoded.width,
    height: encoded.height,
    bytes: encoded.buffer.length,
    settings,
    base64: encoded.buffer.toString('base64'),
  };
}
