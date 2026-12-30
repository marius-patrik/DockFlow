/** Part 2 of 3 — split from ../image-scripting.ts; entry re-exports all parts. */
import { createContext, runInContext } from 'node:vm';
import type {
  AutomationStep,
  PluginManifest,
} from '@dockflow/plugin-image/functions/image-automation';
import {
  missingPermissions,
  SCRIPT_API_VERSION,
} from '@dockflow/plugin-image/functions/image-scripting';
import sharp from 'sharp';
import { applyAutomationStep } from '../image-automation';
import {
  blankLayer,
  createDocument,
  type ImageDocument,
  type ImageLayer,
  newId,
  resizeCanvas,
  selectionMask,
} from '../image-core';
import type { ApplyState, ScriptExtras, ScriptOp, ScriptResult } from './part-01';
import {
  BOOTSTRAP,
  clamp,
  layerByName,
  morphSelection,
  paintSelection,
  parseColor,
  scriptDocumentSummary,
  str,
} from './part-01';

export async function applyScriptOp(
  doc: ImageDocument,
  op: ScriptOp,
  state: ApplyState,
  log: string[],
): Promise<ImageDocument> {
  switch (op.kind) {
    case 'adjust':
    case 'filter':
    case 'resize':
    case 'convertMode':
    case 'convertProfile':
    case 'flatten':
    case 'menuItem':
    case 'layerVisibility':
    case 'layerOpacity':
    case 'duplicateLayer':
    case 'renameLayer':
      return applyAutomationStep(doc, op as AutomationStep, log);
    case 'layerFilter': {
      const layer = layerByName(doc, op.layerName);
      const top = doc.layers[doc.layers.length - 1]!;
      doc.layers[doc.layers.length - 1] = layer;
      const out = await applyAutomationStep(
        doc,
        { kind: 'filter', filter: str(op.filter, 80), params: (op.params ?? {}) as never },
        log,
      );
      const filtered = out.layers[out.layers.length - 1]!;
      out.layers[out.layers.length - 1] = top === layer ? filtered : top;
      const index = out.layers.findIndex((l) => l.id === layer.id);
      if (index >= 0 && top !== layer) out.layers[index] = filtered;
      return out;
    }
    case 'resizeCanvas':
      return resizeCanvas(
        doc,
        Math.round(clamp(op.width, 1, 30000, doc.width)),
        Math.round(clamp(op.height, 1, 30000, doc.height)),
        (['nw', 'n', 'ne', 'w', 'center', 'e', 'sw', 's', 'se'].includes(str(op.anchor))
          ? str(op.anchor)
          : 'center') as never,
      );
    case 'addLayer':
      doc.layers.push(await blankLayer(doc, str(op.name, 120) || `Layer ${doc.layers.length + 1}`));
      return doc;
    case 'deleteLayer': {
      if (doc.layers.length <= 1) throw new Error('Cannot delete the only layer');
      const layer = layerByName(doc, op.layerName);
      doc.layers = doc.layers.filter((l) => l.id !== layer.id);
      return doc;
    }
    case 'layerFillOpacity':
      layerByName(doc, op.layerName).fillOpacity = clamp(op.opacity, 0, 1, 1);
      return doc;
    case 'layerBlendMode': {
      const mode = str(op.mode, 40);
      const valid = [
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
        'behind',
        'clear',
      ];
      if (!valid.includes(mode)) throw new Error(`Unknown blend mode: ${mode}`);
      layerByName(doc, op.layerName).blendMode = mode as ImageLayer['blendMode'];
      return doc;
    }
    case 'layerLocked':
      layerByName(doc, op.layerName).locked = op.locked === true;
      return doc;
    case 'layerColorLabel':
      layerByName(doc, op.layerName).colorLabel = str(op.label, 40) || null;
      return doc;
    case 'selectRect':
    case 'selectEllipse':
      doc.selection = {
        kind: op.kind === 'selectRect' ? 'rect' : 'ellipse',
        x: Math.round(clamp(op.x, -10000, 30000, 0)),
        y: Math.round(clamp(op.y, -10000, 30000, 0)),
        width: Math.max(1, Math.round(clamp(op.width, 1, 30000, 1))),
        height: Math.max(1, Math.round(clamp(op.height, 1, 30000, 1))),
      };
      return doc;
    case 'selectAll':
      doc.selection = { kind: 'rect', x: 0, y: 0, width: doc.width, height: doc.height };
      return doc;
    case 'deselect':
      doc.selection = null;
      return doc;
    case 'invertSelection':
      if (!doc.selection) throw new Error('No selection to invert');
      doc.selection = { ...doc.selection, inverted: !doc.selection.inverted };
      return doc;
    case 'expandSelection':
      morphSelection(doc, Math.abs(clamp(op.px, 0, 1000, 0)));
      return doc;
    case 'contractSelection':
      morphSelection(doc, -Math.abs(clamp(op.px, 0, 1000, 0)));
      return doc;
    case 'featherSelection':
      if (!doc.selection) throw new Error('No selection to feather');
      doc.selection = { ...doc.selection, feather: clamp(op.px, 0, 250, 0) };
      return doc;
    case 'fillSelection':
      return paintSelection(doc, 'fill', parseColor(op.color));
    case 'strokeSelection':
      return paintSelection(
        doc,
        'stroke',
        parseColor(op.color),
        Math.round(clamp(op.width, 1, 100, 1)),
      );
    case 'clearSelection':
      return paintSelection(doc, 'clear', { r: 0, g: 0, b: 0 });
    case 'copySelection':
    case 'cutSelection': {
      const layer = doc.layers[doc.layers.length - 1];
      if (!layer) throw new Error('No layer to copy from');
      const sel = doc.selection;
      const x = Math.max(0, Math.floor(sel?.x ?? 0));
      const y = Math.max(0, Math.floor(sel?.y ?? 0));
      const width = Math.min(doc.width - x, Math.ceil(sel?.width ?? doc.width));
      const height = Math.min(doc.height - y, Math.ceil(sel?.height ?? doc.height));
      const png = await sharp(Buffer.from(layer.pngBase64, 'base64'))
        .extract({ left: x, top: y, width: Math.max(1, width), height: Math.max(1, height) })
        .png()
        .toBuffer();
      state.clipboard = { pngBase64: png.toString('base64'), x, y };
      if (op.kind === 'cutSelection') return paintSelection(doc, 'clear', { r: 0, g: 0, b: 0 });
      return doc;
    }
    case 'pasteSelection': {
      if (!state.clipboard) throw new Error('Clipboard is empty (copy first)');
      const layer = await blankLayer(doc, 'Pasted Layer');
      layer.pngBase64 = (
        await sharp({
          create: {
            width: doc.width,
            height: doc.height,
            channels: 4,
            background: { r: 0, g: 0, b: 0, alpha: 0 },
          },
        })
          .composite([
            {
              input: Buffer.from(state.clipboard.pngBase64, 'base64'),
              left: state.clipboard.x,
              top: state.clipboard.y,
            },
          ])
          .png()
          .toBuffer()
      ).toString('base64');
      doc.layers.push(layer);
      return doc;
    }
    case 'saveSelectionChannel': {
      const mask = selectionMask(doc);
      const alpha = mask
        ? Buffer.from(mask.map((v) => Math.round(v * 255)))
        : Buffer.alloc(doc.width * doc.height, 255);
      const name = str(op.name, 120) || `Alpha ${(doc.channels?.length ?? 0) + 1}`;
      doc.channels = [
        ...(doc.channels ?? []).filter((c) => c.name !== name),
        {
          id: newId(),
          name,
          width: doc.width,
          height: doc.height,
          alphaBase64: alpha.toString('base64'),
        },
      ];
      return doc;
    }
    case 'loadChannel': {
      const channel = (doc.channels ?? []).find((c) => c.name === op.name);
      if (!channel)
        throw new Error(
          `Alpha channel not found: ${str(op.name)} (component channels are read-only)`,
        );
      doc.selection = {
        kind: 'mask',
        x: 0,
        y: 0,
        width: channel.width,
        height: channel.height,
        maskAlphaBase64: channel.alphaBase64,
      };
      return doc;
    }
    case 'deleteChannel': {
      if (!(doc.channels ?? []).some((c) => c.name === op.name))
        throw new Error(`Alpha channel not found: ${str(op.name)}`);
      doc.channels = (doc.channels ?? []).filter((c) => c.name !== op.name);
      return doc;
    }
    case 'addPath': {
      const points = (Array.isArray(op.points) ? op.points : []).slice(0, 1000).map((p) => {
        const pt = (p ?? {}) as Record<string, unknown>;
        return { x: clamp(pt.x, -10000, 30000, 0), y: clamp(pt.y, -10000, 30000, 0) };
      });
      if (points.length < 2) throw new Error('A path needs at least two points');
      const name = str(op.name, 120) || `Path ${(doc.paths?.length ?? 0) + 1}`;
      doc.paths = [
        ...(doc.paths ?? []).filter((p) => p.name !== name),
        { id: newId(), name, points, closed: true },
      ];
      return doc;
    }
    case 'pathToSelection': {
      const path = (doc.paths ?? []).find((p) => p.name === op.name);
      if (!path) throw new Error(`Path not found: ${str(op.name)}`);
      const xs = path.points.map((p) => p.x);
      const ys = path.points.map((p) => p.y);
      doc.selection = {
        kind: 'polygon',
        x: Math.floor(Math.min(...xs)),
        y: Math.floor(Math.min(...ys)),
        width: Math.ceil(Math.max(...xs) - Math.min(...xs)),
        height: Math.ceil(Math.max(...ys) - Math.min(...ys)),
        points: path.points.map((p) => ({ x: p.x, y: p.y })),
      };
      return doc;
    }
    case 'deletePath':
      if (!(doc.paths ?? []).some((p) => p.name === op.name))
        throw new Error(`Path not found: ${str(op.name)}`);
      doc.paths = (doc.paths ?? []).filter((p) => p.name !== op.name);
      return doc;
    case 'addGuide': {
      const orientation: 'horizontal' | 'vertical' =
        op.orientation === 'vertical' ? 'vertical' : 'horizontal';
      doc.guides = [
        ...(doc.guides ?? []),
        { id: newId(), orientation, position: clamp(op.position, -10000, 30000, 0) },
      ].slice(0, 200);
      return doc;
    }
    case 'removeGuide': {
      const index = Math.round(clamp(op.index, 0, 10000, -1));
      if (!doc.guides?.[index]) throw new Error(`Guide not found at index ${index}`);
      doc.guides = doc.guides.filter((_, i) => i !== index);
      return doc;
    }
    case 'addArtboard': {
      const name = str(op.name, 120) || `Artboard ${(doc.artboards?.length ?? 0) + 1}`;
      doc.artboards = [
        ...(doc.artboards ?? []).filter((a) => a.name !== name),
        {
          id: newId(),
          name,
          x: clamp(op.x, -30000, 30000, 0),
          y: clamp(op.y, -30000, 30000, 0),
          width: Math.max(1, clamp(op.width, 1, 30000, doc.width)),
          height: Math.max(1, clamp(op.height, 1, 30000, doc.height)),
        },
      ].slice(0, 100);
      return doc;
    }
    case 'removeArtboard':
      if (!(doc.artboards ?? []).some((a) => a.name === op.name))
        throw new Error(`Artboard not found: ${str(op.name)}`);
      doc.artboards = (doc.artboards ?? []).filter((a) => a.name !== op.name);
      return doc;
    case 'setMetadata': {
      const fields = (op.fields ?? {}) as Record<string, unknown>;
      const next = { ...(doc.metadata ?? {}) };
      for (const key of ['title', 'author', 'copyright', 'description'] as const)
        if (typeof fields[key] === 'string') next[key] = str(fields[key], 500);
      if (Array.isArray(fields.keywords))
        next.keywords = fields.keywords
          .filter((k): k is string => typeof k === 'string')
          .map((k) => k.slice(0, 80))
          .slice(0, 50);
      doc.metadata = next;
      return doc;
    }
    case 'batch':
      log.push(
        `Batch requested: action ${str(op.actionId, 120) || '(none)'} over ${
          Array.isArray(op.documentIds) ? op.documentIds.length : 0
        } documents (run via image.batchProcess)`,
      );
      return doc;
    default:
      throw new Error(`Unknown script operation: ${op.kind}`);
  }
}

/** Run a script against the full object model. Atomic: ops apply to a
 * clone, so any failure leaves the caller's document untouched. */
export async function runImageScript(
  doc: ImageDocument,
  script: string,
  extras: ScriptExtras = {},
): Promise<ScriptResult> {
  if (script.length > 100_000) throw new Error('Script too large (100k limit)');
  const summary = await scriptDocumentSummary(doc);
  const context = createContext(Object.create(null));
  const injected = {
    __summary: summary,
    __extras: {
      version: `Dockflow Image ${SCRIPT_API_VERSION}`,
      apiVersion: SCRIPT_API_VERSION,
      documents: extras.documents ?? [
        {
          id: doc.id,
          name: doc.name,
          width: doc.width,
          height: doc.height,
          layers: doc.layers.length,
        },
      ],
      fonts: extras.fonts ?? [],
      preferences: extras.preferences ?? {},
    },
  };
  // Summary/extras enter as JSON text parsed inside the context, so no
  // host object (or prototype chain) is reachable from script code.
  const prelude = `const __summary = JSON.parse(${JSON.stringify(JSON.stringify(injected.__summary))});\nconst __extras = JSON.parse(${JSON.stringify(JSON.stringify(injected.__extras))});\n`;
  let result: string;
  try {
    result = runInContext(
      `${prelude}${BOOTSTRAP}\n;(() => { ${script}\n })();\nJSON.stringify({ ops: __ops, log: __log })`,
      context,
      { timeout: 2000 },
    ) as string;
  } catch (error) {
    throw new Error(`Script failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  const parsed = JSON.parse(result) as { ops: ScriptOp[]; log: string[] };
  if (parsed.ops.length > 500) throw new Error('Script produced too many operations (500 limit)');
  let current = structuredClone(doc);
  const operations: string[] = [];
  const log = [...parsed.log.slice(0, 200)];
  const state: ApplyState = { clipboard: null };
  for (const op of parsed.ops) {
    current = await applyScriptOp(current, op, state, log);
    operations.push(op.kind);
  }
  return { doc: current, log: log.slice(0, 200), operations };
}

/** Permission-gated, crash-isolated plugin execution (§37). */
export async function runPlugin(
  doc: ImageDocument,
  plugin: PluginManifest,
): Promise<{
  doc: ImageDocument;
  log: string[];
  ok: boolean;
  error?: string | undefined;
  exportFormat?: string | undefined;
}> {
  const log: string[] = [`Plugin ${plugin.name} ${plugin.version} (${plugin.kind})`];
  if (plugin.enabled === false)
    return { doc, log, ok: false, error: `Plugin is disabled: ${plugin.name}` };
  const missing = missingPermissions(plugin);
  if (missing.length)
    return {
      doc,
      log,
      ok: false,
      error: `Plugin lacks permission: ${missing.join(', ')}`,
    };
  try {
    if (plugin.kind === 'file-format') return { doc, log, ok: true, exportFormat: plugin.format };
    if (plugin.kind === 'panel') {
      log.push(`Panel plugin descriptor: ${plugin.panel?.title ?? plugin.name}`);
      return { doc, log, ok: true };
    }
    let current = structuredClone(doc);
    for (const step of plugin.steps ?? []) current = await applyAutomationStep(current, step, log);
    return { doc: current, log, ok: true };
  } catch (error) {
    return {
      doc,
      log,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// --- Verification probes (§37) ---

export interface ScriptApiProbeResult {
  id: string;
  label: string;
  pass: boolean;
  evidence: string;
}

export async function fixtureDocument(): Promise<ImageDocument> {
  const doc = await createDocument('scripting-fixture', 64, 48, { background: 'white' });
  doc.layers[0]!.name = 'Background';
  const top = await blankLayer(doc, 'Paint');
  doc.layers.push(top);
  doc.editLog = [{ at: '2026-12-27T00:00:00.000Z', action: 'Open' }];
  doc.comps = [
    {
      id: 'comp-1',
      name: 'Default',
      state: { [doc.layers[0]!.id]: { visible: true, opacity: 1 } },
    },
  ];
  return doc;
}
