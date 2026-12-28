/** Part 4 of 4 — split from ../rendering.ts; entry re-exports all parts. */
import type {
  BlenderCompositorNode,
  BlenderRenderPass,
  BlenderRenderSettings,
  BlenderSceneDocument,
  BlenderViewLayer,
} from '../scene-types';
import type { RenderOperator } from './part-01';
import { newId, obj } from './part-01';
import type { RenderPlan } from './part-02';
import { normalizeRender, renderPlan } from './part-02';
import type { CompositorBuffer, CompositorEvaluation } from './part-03';
import {
  COMPOSITOR_CATALOGUE,
  cloneBuffer,
  evaluateNode,
  makeBuffer,
  mapPixels,
  metadataStamp,
} from './part-03';

/** Topological compositor evaluation over a capped RGBA buffer.
 * Cycles are reported and broken, never looped. */
export function evaluateCompositor(
  document: BlenderSceneDocument,
  options: {
    frame?: number | undefined;
    width?: number | undefined;
    height?: number | undefined;
    input?: CompositorBuffer | undefined;
  } = {},
): CompositorEvaluation {
  const settings = normalizeRender(document);
  const width = Math.min(256, Math.max(1, Math.round(options.width ?? 64)));
  const height = Math.min(256, Math.max(1, Math.round(options.height ?? 36)));
  const frame = options.frame ?? settings.output.frameStart;
  const base =
    options.input && options.input.width === width && options.input.height === height
      ? cloneBuffer(options.input)
      : mapPixels(makeBuffer(width, height), (_r, _g, _b, _a, x, y) => [
          width <= 1 ? 0 : x / (width - 1),
          height <= 1 ? 0 : y / (height - 1),
          0.25,
          1,
        ]);
  const warnings: string[] = [];
  if (!settings.compositor.useNodes)
    warnings.push('Compositor useNodes is off; graph still evaluated for preview.');
  const nodes = new Map(settings.compositor.nodes.map((node) => [node.id, node]));
  const outputs = new Map<string, CompositorBuffer>();
  const visiting = new Set<string>();
  const evaluated: string[] = [];
  const evaluate = (nodeId: string): CompositorBuffer => {
    const cached = outputs.get(nodeId);
    if (cached) return cached;
    const node = nodes.get(nodeId);
    if (!node) return base;
    if (visiting.has(nodeId)) {
      warnings.push(`Compositor cycle through ${node.name}; broken with the render input.`);
      return base;
    }
    visiting.add(nodeId);
    const inputs = new Map<string, CompositorBuffer>();
    for (const link of settings.compositor.links.filter((l) => l.toNodeId === nodeId)) {
      inputs.set(link.toSocket, evaluate(link.fromNodeId));
    }
    visiting.delete(nodeId);
    const result = node.mute
      ? cloneBuffer(inputs.values().next().value ?? base)
      : evaluateNode(node, inputs, base, frame, warnings);
    outputs.set(nodeId, result);
    evaluated.push(node.id);
    return result;
  };
  const outputNode =
    settings.compositor.nodes.find((node) => node.type === 'composite') ??
    settings.compositor.nodes.find((node) => node.type === 'viewer') ??
    settings.compositor.nodes[settings.compositor.nodes.length - 1];
  const buffer = outputNode ? evaluate(outputNode.id) : base;
  const sum = [0, 0, 0, 0];
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < buffer.data.length; i++) {
    const value = buffer.data[i]!;
    sum[i % 4] = (sum[i % 4] ?? 0) + value;
    if (i % 4 < 3) {
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  const pixels = Math.max(1, width * height);
  return {
    width,
    height,
    meanColor: sum.map((value) => value / pixels) as [number, number, number, number],
    minValue: Number.isFinite(min) ? min : 0,
    maxValue: Number.isFinite(max) ? max : 0,
    evaluatedNodes: evaluated,
    warnings: [...new Set(warnings)],
    buffer,
  };
}

export interface RenderOperatorOptions {
  name?: string;
  frame?: number;
  viewLayerId?: string;
  pass?: BlenderRenderPass;
  nodeId?: string;
  nodeType?: string;
  linkId?: string;
  fromNodeId?: string;
  fromSocket?: string;
  toNodeId?: string;
  toSocket?: string;
  jobId?: string;
  slotId?: string;
  objectId?: string;
  lightId?: string;
  collectionId?: string;
  amount?: number;
  /** Partial settings patch (deep-merged, then normalised). */
  settings?: Record<string, unknown>;
  viewLayer?: Partial<BlenderViewLayer>;
  node?: Partial<BlenderCompositorNode>;
  segments?: [number, number, number, number][];
  sceneName?: string;
  cameraName?: string;
  notes?: string;
}

export const deepMerge = (
  target: Record<string, unknown>,
  patch: Record<string, unknown>,
): void => {
  for (const [key, value] of Object.entries(patch)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const existing = obj(target[key]);
      deepMerge(existing, value as Record<string, unknown>);
      target[key] = existing;
    } else {
      target[key] = value;
    }
  }
};

/** Freestyle SVG from line sets/styles + supplied 2D segments. */
export function freestyleSvg(
  settings: BlenderRenderSettings,
  segments: [number, number, number, number][],
  width = 640,
  height = 360,
): string {
  const style = settings.freestyle.lineStyles[0];
  const color = style
    ? `rgb(${style.color.map((c) => Math.round(c * 255)).join(',')})`
    : 'rgb(0,0,0)';
  const paths = segments
    .slice(0, 10000)
    .map(([x1, y1, x2, y2]) => `<path d="M ${x1} ${y1} L ${x2} ${y2}"/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><g fill="none" stroke="${color}" stroke-opacity="${style?.alpha ?? 1}" stroke-width="${style?.thickness ?? 1}">${paths}</g></svg>`;
}

export interface RenderOperatorResult {
  message: string;
  plan: RenderPlan;
  evaluation: Omit<CompositorEvaluation, 'buffer'> | null;
  svg: string | null;
  stamp: string | null;
}

export function applyRenderOperator(
  document: BlenderSceneDocument,
  operator: RenderOperator,
  options: RenderOperatorOptions = {},
): RenderOperatorResult {
  const settings = normalizeRender(document);
  let message: string = operator;
  let svg: string | null = null;
  let stamp: string | null = null;
  const layer = () =>
    settings.viewLayers.find((candidate) => candidate.id === options.viewLayerId) ??
    settings.viewLayers.find((candidate) => candidate.id === settings.activeViewLayerId) ??
    settings.viewLayers[0]!;
  switch (operator) {
    case 'updateSettings': {
      if (options.settings) {
        const merged = structuredClone(settings) as unknown as Record<string, unknown>;
        deepMerge(merged, options.settings);
        document.render = merged as unknown as BlenderRenderSettings;
        normalizeRender(document);
      }
      message = `Render settings updated (${document.render?.engine})`;
      break;
    }
    case 'addViewLayer': {
      const created: BlenderViewLayer = {
        id: newId('view-layer'),
        name: options.name ?? `ViewLayer ${settings.viewLayers.length + 1}`,
        useForRendering: true,
        passes: ['combined'],
        aovs: [],
        overrideMaterialId: '',
        excludeCollectionIds: [],
      };
      settings.viewLayers.push(created);
      settings.activeViewLayerId = created.id;
      message = `Added view layer ${created.name}`;
      break;
    }
    case 'updateViewLayer': {
      Object.assign(layer(), options.viewLayer ?? {});
      if (options.name) layer().name = options.name;
      message = `Updated view layer ${layer().name}`;
      break;
    }
    case 'deleteViewLayer': {
      if (settings.viewLayers.length <= 1) throw new Error('Cannot delete the last view layer');
      settings.viewLayers = settings.viewLayers.filter((candidate) => candidate.id !== layer().id);
      settings.activeViewLayerId = settings.viewLayers[0]!.id;
      message = 'Deleted view layer';
      break;
    }
    case 'togglePass': {
      const pass = options.pass ?? 'combined';
      const target = layer();
      target.passes = target.passes.includes(pass)
        ? target.passes.filter((candidate) => candidate !== pass)
        : [...target.passes, pass];
      if (target.passes.length === 0) target.passes = ['combined'];
      message = `${pass} pass ${target.passes.includes(pass) ? 'enabled' : 'disabled'} on ${target.name}`;
      break;
    }
    case 'addAov': {
      layer().aovs.push({ name: options.name ?? `AOV ${layer().aovs.length + 1}`, type: 'colour' });
      message = `Added AOV to ${layer().name}`;
      break;
    }
    case 'removeAov': {
      layer().aovs = layer().aovs.filter((aov) => aov.name !== options.name);
      message = `Removed AOV from ${layer().name}`;
      break;
    }
    case 'addCompositorNode': {
      const type = options.nodeType ?? 'invert';
      if (!COMPOSITOR_CATALOGUE.some((entry) => entry.type === type)) {
        throw new Error(`Unknown compositor node type ${type}`);
      }
      const node: BlenderCompositorNode = {
        id: newId('node'),
        type,
        name: options.name ?? type,
        position: [settings.compositor.nodes.length * 220, 0],
        mute: false,
        params: {},
        color: [0.5, 0.5, 0.5, 1],
        text: '',
      };
      settings.compositor.nodes.push(node);
      message = `Added compositor node ${type} (${node.id})`;
      break;
    }
    case 'removeCompositorNode': {
      settings.compositor.nodes = settings.compositor.nodes.filter(
        (node) => node.id !== options.nodeId,
      );
      settings.compositor.links = settings.compositor.links.filter(
        (link) => link.fromNodeId !== options.nodeId && link.toNodeId !== options.nodeId,
      );
      message = 'Removed compositor node';
      break;
    }
    case 'updateCompositorNode': {
      const node = settings.compositor.nodes.find((candidate) => candidate.id === options.nodeId);
      if (!node) throw new Error(`Compositor node ${options.nodeId} not found`);
      Object.assign(node, options.node ?? {});
      message = `Updated compositor node ${node.name}`;
      break;
    }
    case 'linkCompositor': {
      const from = settings.compositor.nodes.find((node) => node.id === options.fromNodeId);
      const to = settings.compositor.nodes.find((node) => node.id === options.toNodeId);
      if (!from || !to) throw new Error('Compositor link endpoints not found');
      if (from.id === to.id) throw new Error('Compositor node cannot link to itself');
      const toSocket = options.toSocket ?? 'image';
      settings.compositor.links = settings.compositor.links.filter(
        (link) => !(link.toNodeId === to.id && link.toSocket === toSocket),
      );
      settings.compositor.links.push({
        id: newId('link'),
        fromNodeId: from.id,
        fromSocket: options.fromSocket ?? 'image',
        toNodeId: to.id,
        toSocket,
      });
      message = `Linked ${from.name} to ${to.name}`;
      break;
    }
    case 'unlinkCompositor': {
      settings.compositor.links = settings.compositor.links.filter(
        (link) => link.id !== options.linkId,
      );
      message = 'Removed compositor link';
      break;
    }
    case 'addLineSet': {
      settings.freestyle.enabled = true;
      settings.freestyle.lineSets.push({
        id: newId('line-set'),
        name: options.name ?? `LineSet ${settings.freestyle.lineSets.length + 1}`,
        collectionId: options.collectionId ?? '',
        silhouette: true,
        crease: true,
        border: true,
      });
      message = 'Added freestyle line set';
      break;
    }
    case 'addLineStyle': {
      settings.freestyle.lineStyles.push({
        id: newId('line-style'),
        name: options.name ?? `LineStyle ${settings.freestyle.lineStyles.length + 1}`,
        color: [0, 0, 0],
        alpha: 1,
        thickness: options.amount ?? 1,
        chaining: true,
        splitting: false,
      });
      message = 'Added freestyle line style';
      break;
    }
    case 'toggleLightLink': {
      const lightId = options.lightId ?? '';
      const collectionId = options.collectionId ?? '';
      if (!lightId || !collectionId) throw new Error('lightId and collectionId are required');
      let link = settings.lightLinking.find((candidate) => candidate.lightId === lightId);
      if (!link) {
        link = {
          lightId,
          includeCollectionIds: [],
          excludeCollectionIds: [],
          shadowCollectionIds: [],
        };
        settings.lightLinking.push(link);
      }
      link.includeCollectionIds = link.includeCollectionIds.includes(collectionId)
        ? link.includeCollectionIds.filter((id) => id !== collectionId)
        : [...link.includeCollectionIds, collectionId];
      message = `Light linking updated for ${lightId}`;
      break;
    }
    case 'toggleShadowCatcher':
    case 'toggleHoldout': {
      const objectId = options.objectId ?? '';
      if (!objectId) throw new Error('objectId is required');
      const list =
        operator === 'toggleShadowCatcher'
          ? settings.shadowCatcherObjectIds
          : settings.holdoutObjectIds;
      const next = list.includes(objectId)
        ? list.filter((id) => id !== objectId)
        : [...list, objectId];
      if (operator === 'toggleShadowCatcher') settings.shadowCatcherObjectIds = next;
      else settings.holdoutObjectIds = next;
      message = `${operator === 'toggleShadowCatcher' ? 'Shadow catcher' : 'Holdout'} toggled for ${objectId}`;
      break;
    }
    case 'queueJob': {
      const plan = renderPlan(document, options.frame ?? settings.output.frameStart);
      const job = {
        id: newId('job'),
        name: options.name ?? `Render ${settings.output.frameStart}-${settings.output.frameEnd}`,
        frameStart: settings.output.frameStart,
        frameEnd: settings.output.frameEnd,
        frameStep: settings.output.frameStep,
        priority: settings.performance.queuePriority,
        status: 'queued' as const,
        tilesDone: 0,
        tilesTotal: plan.tilesPerFrame,
        framesDone: 0,
      };
      settings.jobs.push(job);
      settings.jobs.sort((a, b) => b.priority - a.priority);
      message = `Queued render job ${job.name} (${plan.frameCount} frames, ${plan.tilesPerFrame} tiles/frame)`;
      break;
    }
    case 'advanceJob': {
      const job =
        settings.jobs.find((candidate) => candidate.id === options.jobId) ??
        settings.jobs.find(
          (candidate) => candidate.status === 'queued' || candidate.status === 'running',
        );
      if (!job) throw new Error('No queued or running render job');
      job.status = 'running';
      const frameCount = Math.floor((job.frameEnd - job.frameStart) / job.frameStep) + 1;
      job.tilesDone += Math.max(1, Math.round(options.amount ?? job.tilesTotal));
      while (job.tilesDone >= job.tilesTotal && job.framesDone < frameCount) {
        job.tilesDone -= job.tilesTotal;
        job.framesDone++;
      }
      if (job.framesDone >= frameCount) {
        job.status = 'done';
        job.tilesDone = job.tilesTotal;
        message = `Render job ${job.name} done (${frameCount} frames)`;
      } else {
        message = `Render job ${job.name}: frame ${job.framesDone + 1}/${frameCount}, tile ${job.tilesDone}/${job.tilesTotal}`;
      }
      break;
    }
    case 'cancelJob': {
      const job =
        settings.jobs.find((candidate) => candidate.id === options.jobId) ?? settings.jobs[0];
      if (!job) throw new Error('No render job to cancel');
      job.status = 'cancelled';
      message = `Cancelled render job ${job.name} at frame ${job.framesDone + 1}`;
      break;
    }
    case 'resumeJob': {
      const job =
        settings.jobs.find((candidate) => candidate.id === options.jobId) ??
        settings.jobs.find((candidate) => candidate.status === 'cancelled');
      if (!job) throw new Error('No cancelled render job to resume');
      job.status = 'queued';
      message = `Resumed render job ${job.name} from frame ${job.framesDone + 1}`;
      break;
    }
    case 'addSlot': {
      const evaluation = evaluateCompositor(document, { frame: options.frame });
      const plan = renderPlan(document, options.frame);
      const slot = {
        id: newId('slot'),
        name: options.name ?? `Slot ${settings.slots.length + 1}`,
        frame: options.frame ?? settings.output.frameStart,
        engine: settings.engine,
        width: plan.width,
        height: plan.height,
        stamp: metadataStamp(
          settings,
          options.frame ?? settings.output.frameStart,
          options.sceneName ?? 'Scene',
          options.cameraName ?? 'Camera',
          options.notes ?? '',
          new Date(),
        ),
        meanColor: evaluation.meanColor,
      };
      settings.slots.push(slot);
      settings.activeSlotId = slot.id;
      stamp = slot.stamp;
      message = `Stored render slot ${slot.name}`;
      break;
    }
    case 'deleteSlot': {
      settings.slots = settings.slots.filter((slot) => slot.id !== options.slotId);
      message = 'Deleted render slot';
      break;
    }
    case 'freestyleSvg': {
      svg = freestyleSvg(settings, options.segments ?? []);
      message = `Freestyle SVG exported (${(options.segments ?? []).length} segments)`;
      break;
    }
    case 'metadataStamp': {
      stamp = metadataStamp(
        settings,
        options.frame ?? settings.output.frameStart,
        options.sceneName ?? 'Scene',
        options.cameraName ?? 'Camera',
        options.notes ?? '',
        new Date(),
      );
      message = 'Metadata stamp generated';
      break;
    }
  }
  normalizeRender(document);
  const evaluation = evaluateCompositor(document, { frame: options.frame });
  const { buffer: _buffer, ...summary } = evaluation;
  return {
    message,
    plan: renderPlan(document, options.frame),
    evaluation: summary,
    svg,
    stamp,
  };
}
