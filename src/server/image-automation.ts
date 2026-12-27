import { createContext, runInContext } from 'node:vm';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import {
  type ActionSet,
  type AutomationStep,
  batchFileName,
  contactSheetLayout,
  type DocSummary,
  dedupeFileNames,
  fitWithin,
  type ImageProcessorOptions,
  normalizeProcessorOptions,
  type PlaybackMode,
  type PluginManifest,
  picturePackageLayout,
  playbackPlan,
} from '../lib/image-automation';
import { convertToProfile, runAction } from './image-color';
import {
  duplicateLayer,
  exportImage,
  exportPng,
  type ImageDocument,
  resizeImage,
  savePsd,
} from './image-core';

/** Image slice 11: automation executor (parity §21). Action playback
 * (conditional/stop/menu/path/layer steps over the slice-5 step engine),
 * batch + Image Processor over document sets with per-file error log,
 * sandboxed JavaScript scripting against a document object model,
 * declarative plugin execution, contact sheet / picture package / PDF
 * presentation. All server-side; no new dependencies. */

export const docSummary = (doc: ImageDocument): DocSummary => ({
  width: doc.width,
  height: doc.height,
  layerCount: doc.layers.length,
  layerKinds: [...new Set(doc.layers.map((l) => l.kind ?? 'pixel'))],
  hasSelection: !!doc.selection,
  colorMode: doc.colorMode ?? 'rgb',
});

export interface PlayResult {
  doc: ImageDocument;
  log: string[];
  stoppedAt?: string | undefined;
  warnings: string[];
}

/** Play an action. Stop steps halt playback unless allowContinue and the
 * caller confirmed; menu items map to known commands (flatten, invert,
 * grayscale, duplicate layer) and unknown commands are logged, not faked. */
export async function playAction(
  doc: ImageDocument,
  sets: ActionSet[],
  actionId: string,
  options: {
    mode?: PlaybackMode | undefined;
    pauseMs?: number | undefined;
    confirmStops?: boolean | undefined;
  } = {},
): Promise<PlayResult> {
  const plan = playbackPlan(sets, actionId, docSummary(doc), options);
  const log: string[] = [];
  let current = doc;
  for (const entry of plan.entries) {
    const step = entry.step;
    if (step.kind === 'stop') {
      log.push(`Stop: ${step.message}`);
      if (!step.allowContinue || !options.confirmStops)
        return { doc: current, log, stoppedAt: step.message, warnings: plan.warnings };
      continue;
    }
    current = await applyAutomationStep(current, step, log);
    log.push(`${entry.actionName} · ${entry.label}`);
  }
  return { doc: current, log, warnings: plan.warnings };
}

export async function applyAutomationStep(
  doc: ImageDocument,
  step: AutomationStep,
  log: string[] = [],
): Promise<ImageDocument> {
  switch (step.kind) {
    case 'adjust':
    case 'filter':
    case 'resize':
    case 'convertMode':
    case 'convertProfile':
    case 'flatten':
      return runAction(doc, [step as never]);
    case 'stop':
      log.push(`Stop: ${step.message}`);
      return doc;
    case 'conditional':
      log.push('Conditional resolved by playback plan');
      return doc;
    case 'insertPath': {
      const path = (doc.paths ?? []).find((p) => p.name === step.pathName);
      if (!path) throw new Error(`Path not found: ${step.pathName}`);
      log.push(`Inserted path ${path.name} (${path.points.length} points)`);
      return doc;
    }
    case 'menuItem':
      return applyMenuCommand(doc, step.command, log);
    case 'layerVisibility': {
      const layer = doc.layers.find((l) => l.name === step.layerName);
      if (!layer) throw new Error(`Layer not found: ${step.layerName}`);
      layer.visible = step.visible;
      return doc;
    }
    case 'layerOpacity': {
      const layer = doc.layers.find((l) => l.name === step.layerName);
      if (!layer) throw new Error(`Layer not found: ${step.layerName}`);
      layer.opacity = Math.min(1, Math.max(0, step.opacity));
      return doc;
    }
    case 'duplicateLayer': {
      const layer = step.layerName
        ? doc.layers.find((l) => l.name === step.layerName)
        : doc.layers[doc.layers.length - 1];
      if (!layer) throw new Error(`Layer not found: ${step.layerName ?? '(top)'}`);
      doc.layers.push(duplicateLayer(layer));
      return doc;
    }
    case 'renameLayer': {
      const layer = doc.layers.find((l) => l.name === step.layerName);
      if (!layer) throw new Error(`Layer not found: ${step.layerName}`);
      layer.name = step.newName.slice(0, 120);
      return doc;
    }
  }
}

const MENU_COMMANDS: Record<string, AutomationStep> = {
  'layer.flatten': { kind: 'flatten' },
  'image.invert': { kind: 'adjust', invert: true },
  'image.grayscale': { kind: 'adjust', grayscale: true },
  'layer.duplicate': { kind: 'duplicateLayer' },
  'image.convert-srgb': { kind: 'convertProfile', profile: 'srgb' },
};

async function applyMenuCommand(
  doc: ImageDocument,
  command: string,
  log: string[],
): Promise<ImageDocument> {
  const step = MENU_COMMANDS[command];
  if (!step) {
    log.push(`Menu item not available in automation: ${command}`);
    return doc;
  }
  return applyAutomationStep(doc, step, log);
}

// --- Batch / Image Processor ---

export interface BatchFile {
  name: string;
  dataBase64: string;
  bytes: number;
  format: string;
  width: number;
  height: number;
}

export interface BatchResult {
  files: BatchFile[];
  errors: { source: string; message: string }[];
  errorLog: string;
}

const extFor = (format: string) => (format === 'jpeg' ? 'jpg' : format);

/** Image Processor: each source document optionally runs an action, then
 * exports every requested format (resize-to-fit, sRGB, quality, PSD/TIFF).
 * Failures are collected per file into an error log; the batch continues. */
export async function imageProcessor(
  docs: ImageDocument[],
  sets: ActionSet[],
  rawOptions: ImageProcessorOptions,
): Promise<BatchResult> {
  const options = normalizeProcessorOptions(rawOptions);
  const files: BatchFile[] = [];
  const errors: { source: string; message: string }[] = [];
  for (const [index, source] of docs.entries()) {
    try {
      let doc = structuredClone(source);
      if (options.actionId) {
        const played = await playAction(doc, sets, options.actionId, { confirmStops: true });
        doc = played.doc;
      }
      for (const fmt of options.formats) {
        let out = doc;
        if (fmt.convertToSrgb && (out.profile ?? 'srgb') !== 'srgb')
          out = await convertToProfile(out, 'srgb');
        if (fmt.resizeToFit) {
          const fit = fitWithin(out.width, out.height, fmt.resizeToFit);
          if (fit.width !== out.width || fit.height !== out.height)
            out = await resizeImage(out, fit.width, fit.height);
        }
        const buffer =
          fmt.format === 'psd'
            ? await savePsd(out)
            : await exportImage(out, fmt.format, fmt.quality ?? 90);
        const name = `${batchFileName(options.naming, {
          name: source.name,
          index,
          width: out.width,
          height: out.height,
          format: fmt.format,
        })}.${extFor(fmt.format)}`;
        files.push({
          name,
          dataBase64: buffer.toString('base64'),
          bytes: buffer.length,
          format: fmt.format,
          width: out.width,
          height: out.height,
        });
      }
    } catch (error) {
      errors.push({
        source: source.name,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
  const names = dedupeFileNames(files.map((f) => f.name));
  files.forEach((f, i) => {
    f.name = names[i]!;
  });
  const errorLog = errors.length
    ? errors.map((e) => `${new Date().toISOString()}\t${e.source}\t${e.message}`).join('\n')
    : '';
  return { files, errors, errorLog };
}

// --- Sandboxed scripting ---

export interface ScriptResult {
  doc: ImageDocument;
  log: string[];
  operations: string[];
}

/** Run a JavaScript script against the document object model in a node:vm
 * context with no host objects: the API is defined inside the context and
 * records declarative operations, which the server then applies through
 * the same step engine as actions. Scripts cannot reach process/require/
 * filesystem — only `app`, `console.log`, and plain JS. */
export async function runImageScript(doc: ImageDocument, script: string): Promise<ScriptResult> {
  if (script.length > 100_000) throw new Error('Script too large (100k limit)');
  const summary = {
    name: doc.name,
    width: doc.width,
    height: doc.height,
    colorMode: doc.colorMode ?? 'rgb',
    layers: doc.layers.map((l) => ({
      name: l.name,
      visible: l.visible,
      opacity: l.opacity,
      kind: l.kind ?? 'pixel',
    })),
    hasSelection: !!doc.selection,
  };
  const bootstrap = `
    const __ops = [];
    const __log = [];
    const console = { log: (...a) => __log.push(a.map(String).join(' ')) };
    const __doc = ${JSON.stringify(summary)};
    const app = {
      activeDocument: {
        get name() { return __doc.name; },
        get width() { return __doc.width; },
        get height() { return __doc.height; },
        get colorMode() { return __doc.colorMode; },
        get layers() { return __doc.layers; },
        get hasSelection() { return __doc.hasSelection; },
        resizeImage(width, height) { __ops.push({ kind: 'resize', width, height }); },
        flatten() { __ops.push({ kind: 'flatten' }); },
        convertMode(mode) { __ops.push({ kind: 'convertMode', mode }); },
        convertProfile(profile) { __ops.push({ kind: 'convertProfile', profile }); },
        adjust(params) { __ops.push({ kind: 'adjust', ...(params || {}) }); },
        applyFilter(filter, params) { __ops.push({ kind: 'filter', filter, params: params || {} }); },
        duplicateLayer(name) { __ops.push({ kind: 'duplicateLayer', layerName: name }); },
        setLayerVisibility(name, visible) { __ops.push({ kind: 'layerVisibility', layerName: name, visible: !!visible }); },
        setLayerOpacity(name, opacity) { __ops.push({ kind: 'layerOpacity', layerName: name, opacity }); },
        renameLayer(name, newName) { __ops.push({ kind: 'renameLayer', layerName: name, newName }); },
        menuItem(command) { __ops.push({ kind: 'menuItem', command }); },
      },
    };
  `;
  const context = createContext(Object.create(null));
  const result = runInContext(
    `${bootstrap}\n;(() => { ${script}\n })();\nJSON.stringify({ ops: __ops, log: __log })`,
    context,
    { timeout: 2000 },
  ) as string;
  const parsed = JSON.parse(result) as { ops: AutomationStep[]; log: string[] };
  if (parsed.ops.length > 500) throw new Error('Script produced too many operations (500 limit)');
  let current = doc;
  const operations: string[] = [];
  for (const op of parsed.ops) {
    current = await applyAutomationStep(current, op, operations);
    operations.push(op.kind);
  }
  return { doc: current, log: parsed.log.slice(0, 200), operations };
}

// --- Plugins ---

export async function runPlugin(
  doc: ImageDocument,
  plugin: PluginManifest,
): Promise<{ doc: ImageDocument; log: string[]; exportFormat?: string | undefined }> {
  const log: string[] = [`Plugin ${plugin.name} ${plugin.version} (${plugin.kind})`];
  if (plugin.kind === 'file-format') return { doc, log, exportFormat: plugin.format };
  if (plugin.kind === 'panel') {
    log.push(`Panel plugin descriptor: ${plugin.panel?.title ?? plugin.name}`);
    return { doc, log };
  }
  let current = doc;
  for (const step of plugin.steps ?? []) current = await applyAutomationStep(current, step, log);
  return { doc: current, log };
}

// --- Contact sheet / picture package / PDF presentation ---

const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function thumbnail(doc: ImageDocument, width: number, height: number): Promise<Buffer> {
  return sharp(await exportPng(doc))
    .resize(width, height, { fit: 'inside', background: { r: 255, g: 255, b: 255, alpha: 1 } })
    .flatten({ background: { r: 255, g: 255, b: 255 } })
    .png()
    .toBuffer();
}

export async function contactSheet(
  docs: ImageDocument[],
  options: {
    columns?: number | undefined;
    labels?: boolean | undefined;
    pageWidth?: number | undefined;
    pageHeight?: number | undefined;
  } = {},
): Promise<Buffer> {
  const layout = contactSheetLayout(docs.length, options);
  const composites: sharp.OverlayOptions[] = [];
  for (const [i, doc] of docs.entries()) {
    const cell = layout.cells[i]!;
    const thumb = await thumbnail(doc, cell.width, cell.height);
    const meta = await sharp(thumb).metadata();
    composites.push({
      input: thumb,
      left: cell.x + Math.round((cell.width - (meta.width ?? cell.width)) / 2),
      top: cell.y + Math.round((cell.height - (meta.height ?? cell.height)) / 2),
    });
    if (layout.labelHeight) {
      const label = Buffer.from(
        `<svg width="${cell.width}" height="${layout.labelHeight}"><text x="${cell.width / 2}" y="18" font-family="DejaVu Sans" font-size="14" text-anchor="middle" fill="#222">${escapeXml(doc.name.slice(0, 60))}</text></svg>`,
      );
      composites.push({ input: label, left: cell.x, top: cell.y + cell.height });
    }
  }
  return sharp({
    create: {
      width: layout.pageWidth,
      height: layout.pageHeight,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .composite(composites)
    .png()
    .toBuffer();
}

export async function picturePackage(
  doc: ImageDocument,
  sizes: { width: number; height: number; count: number }[],
): Promise<Buffer> {
  const page = { width: 1240, height: 1754 };
  const cells = picturePackageLayout(sizes, page);
  const composites: sharp.OverlayOptions[] = [];
  for (const cell of cells) {
    composites.push({
      input: await sharp(await exportPng(doc))
        .resize(cell.width, cell.height, { fit: 'cover' })
        .png()
        .toBuffer(),
      left: cell.x,
      top: cell.y,
    });
  }
  return sharp({
    create: {
      width: page.width,
      height: page.height,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .composite(composites)
    .png()
    .toBuffer();
}

export async function pdfPresentation(docs: ImageDocument[]): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  for (const doc of docs) {
    const png = await pdf.embedPng(await exportPng(doc));
    const page = pdf.addPage([842, 595]);
    const scale = Math.min(842 / doc.width, 595 / doc.height);
    const w = doc.width * scale;
    const h = doc.height * scale;
    page.drawImage(png, { x: (842 - w) / 2, y: (595 - h) / 2, width: w, height: h });
  }
  return Buffer.from(await pdf.save());
}
