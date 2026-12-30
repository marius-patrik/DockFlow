import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import { applyDataSet } from '@dockflow/plugin-vector/functions/illustrator/apply-data-set';
import { attachToPlane } from '@dockflow/plugin-vector/functions/illustrator/attach-to-plane';
import { findNode } from '@dockflow/plugin-vector/functions/illustrator/automation-find-node';
import { captureDataSet } from '@dockflow/plugin-vector/functions/illustrator/capture-data-set';
import { createGraph } from '@dockflow/plugin-vector/functions/illustrator/create-graph';
import { defaultTraceOptions } from '@dockflow/plugin-vector/functions/illustrator/default-trace-options';
import { dimensionArtwork } from '@dockflow/plugin-vector/functions/illustrator/dimension-artwork';
import { effectivePpi } from '@dockflow/plugin-vector/functions/illustrator/effective-ppi';
import { exportActionSet } from '@dockflow/plugin-vector/functions/illustrator/export-action-set';
import { exportVariablesXml } from '@dockflow/plugin-vector/functions/illustrator/export-variables-xml';
import { importActionSet } from '@dockflow/plugin-vector/functions/illustrator/import-action-set';
import { importVariablesXml } from '@dockflow/plugin-vector/functions/illustrator/import-variables-xml';
import { measurePoints } from '@dockflow/plugin-vector/functions/illustrator/measure-points';
import {
  type ActionDef,
  type DimensionSpec,
  defaultAppearance,
  type GraphType,
  newId,
  normalizeDocument,
  type VectorDocument,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { parseGraphData } from '@dockflow/plugin-vector/functions/illustrator/parse-graph-data';
import { PERSPECTIVE_PRESETS } from '@dockflow/plugin-vector/functions/illustrator/perspective';
import { playAction } from '@dockflow/plugin-vector/functions/illustrator/play-action';
import { regenerateGraph } from '@dockflow/plugin-vector/functions/illustrator/regenerate-graph';
import { runScript } from '@dockflow/plugin-vector/functions/illustrator/run-script';
import { exportSvg } from '@dockflow/plugin-vector/functions/illustrator/svg';
import {
  TRACE_PRESETS,
  type TraceOptions,
} from '@dockflow/plugin-vector/functions/illustrator/trace';
import { tracePixels } from '@dockflow/plugin-vector/functions/illustrator/trace-pixels';
import { transposeGraphData } from '@dockflow/plugin-vector/functions/illustrator/transpose-graph-data';
import JSZip from 'jszip';
import sharp from 'sharp';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/**
 * Illustrator slice-8 procedures (parity §15/§18–§20): placed images +
 * links, image trace (sharp decode, pure trace engine), perspective
 * attach, dimensions, variables/data sets, graphs, actions, script API
 * and batch automation. Spread into the illustrator router; every
 * procedure auto-projects as an MCP tool (dockflow_illustrator_*).
 * No new dependencies.
 */
const documentInput = jsonObjectWithinBytes(16 * 1024 * 1024);
const doc = (input: { document: unknown }): VectorDocument => normalizeDocument(input.document);

const traceOptionsInput = z
  .object({
    preset: z.string().optional(),
    mode: z.enum(['color', 'grayscale', 'black-white']).optional(),
    colors: z.number().int().min(2).max(256).optional(),
    paths: z.number().min(0).max(100).optional(),
    corners: z.number().min(0).max(100).optional(),
    noise: z.number().int().min(0).max(100000).optional(),
    method: z.enum(['abutting', 'overlapping']).optional(),
    ignoreWhite: z.boolean().optional(),
    snapCurvesToLines: z.boolean().optional(),
    createFills: z.boolean().optional(),
    createStrokes: z.boolean().optional(),
    palette: z.enum(['automatic', 'limited', 'full-tone', 'document']).optional(),
    threshold: z.number().min(0).max(255).optional(),
  })
  .default({});

function resolveTraceOptions(
  input: z.infer<typeof traceOptionsInput>,
  document: VectorDocument,
): TraceOptions {
  const { preset, ...rest } = input;
  return {
    ...defaultTraceOptions(),
    ...(preset ? (TRACE_PRESETS[preset] ?? {}) : {}),
    ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)),
    documentColors: document.swatches.map((s) => s.color),
  } as TraceOptions;
}

async function decodePixels(base64: string, maxSide = 512) {
  const buffer = Buffer.from(base64, 'base64');
  const image = sharp(buffer, { limitInputPixels: 64_000_000 });
  const metadata = await image.metadata();
  const scale = Math.min(1, maxSide / Math.max(metadata.width ?? 1, metadata.height ?? 1));
  const width = Math.max(1, Math.round((metadata.width ?? 1) * scale));
  const height = Math.max(1, Math.round((metadata.height ?? 1) * scale));
  const { data, info } = await image
    .resize(width, height, { fit: 'fill' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height, metadata };
}

const imageNodes = (document: VectorDocument) =>
  document.nodes.filter((n): n is Extract<VectorNode, { kind: 'image' }> => n.kind === 'image');

export const illustratorAutomationProcedures = {
  placeImage: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        name: z.string().max(200).default('Placed image'),
        /** Base64 raster (JPEG/PNG/TIFF/GIF/WebP/PSD via sharp). */
        base64: z
          .string()
          .max(24 * 1024 * 1024)
          .optional(),
        linkPath: z.string().max(1000).optional(),
        embedded: z.boolean().default(true),
        x: z.number().default(60),
        y: z.number().default(60),
        width: z.number().positive().max(10000).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      let naturalWidth = 800;
      let naturalHeight = 600;
      let colorSpace = 'srgb';
      let format = 'png';
      let src: string | undefined;
      if (input.base64) {
        const buffer = Buffer.from(input.base64, 'base64');
        const metadata = await sharp(buffer, { limitInputPixels: 64_000_000 }).metadata();
        naturalWidth = metadata.width ?? naturalWidth;
        naturalHeight = metadata.height ?? naturalHeight;
        colorSpace = metadata.space ?? colorSpace;
        format = metadata.format ?? format;
        if (input.embedded)
          src = `data:image/${format === 'jpg' ? 'jpeg' : format};base64,${input.base64}`;
      }
      const width = input.width ?? Math.min(480, naturalWidth);
      const node: VectorNode = {
        kind: 'image',
        id: newId('image'),
        name: input.name,
        x: input.x,
        y: input.y,
        width,
        height: (width * naturalHeight) / Math.max(1, naturalWidth),
        src,
        linkPath: input.linkPath,
        embedded: input.embedded && Boolean(src),
        naturalWidth,
        naturalHeight,
        colorSpace,
        format,
        linkStatus: 'ok',
        appearance: { ...defaultAppearance(), items: [] },
        visible: true,
        locked: false,
      };
      return {
        document: { ...document, nodes: [...document.nodes, node] },
        nodeId: node.id,
        effectivePpi: effectivePpi(naturalWidth, width),
      };
    }),

  links: protectedProcedure.input(z.object({ document: documentInput })).query(({ input }) => {
    const document = doc(input);
    return {
      links: imageNodes(document).map((node) => ({
        nodeId: node.id,
        name: node.name,
        status: node.linkStatus ?? (node.src || node.linkPath ? 'ok' : 'missing'),
        embedded: node.embedded,
        path: node.linkPath ?? null,
        format: node.format,
        colorSpace: node.colorSpace,
        naturalWidth: node.naturalWidth,
        naturalHeight: node.naturalHeight,
        placedWidth: node.width,
        placedHeight: node.height,
        effectivePpi: effectivePpi(node.naturalWidth, node.width),
        lowResolution: effectivePpi(node.naturalWidth, node.width) < 150,
      })),
    };
  }),

  updateLink: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: z.string(),
        action: z.enum(['relink', 'embed', 'unembed', 'crop', 'reset-crop', 'go-to']),
        linkPath: z.string().max(1000).optional(),
        base64: z
          .string()
          .max(24 * 1024 * 1024)
          .optional(),
        crop: z
          .object({
            top: z.number().min(0).max(0.95),
            right: z.number().min(0).max(0.95),
            bottom: z.number().min(0).max(0.95),
            left: z.number().min(0).max(0.95),
          })
          .optional(),
      }),
    )
    .mutation(({ input }) => {
      const document = doc(input);
      const node = imageNodes(document).find((n) => n.id === input.nodeId);
      if (!node) throw new Error('Placed image not found');
      if (input.action === 'go-to')
        return {
          document,
          bounds: { x: node.x, y: node.y, width: node.width, height: node.height },
        };
      if (input.action === 'unembed') {
        // Extraction: hand the embedded bytes back as a file payload.
        const match = /^data:image\/([a-z]+);base64,(.*)$/.exec(node.src ?? '');
        return {
          document: {
            ...document,
            nodes: document.nodes.map((n) =>
              n.id === node.id && n.kind === 'image'
                ? {
                    ...n,
                    embedded: false,
                    linkPath: input.linkPath ?? `${node.name}.${node.format}`,
                  }
                : n,
            ),
          },
          filename: `${node.name}.${match?.[1] ?? node.format}`,
          base64: match?.[2] ?? '',
        };
      }
      const patch: PartialUndefined<Extract<VectorNode, { kind: 'image' }>> =
        input.action === 'relink'
          ? {
              linkPath: input.linkPath,
              embedded: false,
              linkStatus: 'ok',
              ...(input.base64 ? { src: `data:image/${node.format};base64,${input.base64}` } : {}),
            }
          : input.action === 'embed'
            ? {
                embedded: true,
                src:
                  node.src ??
                  (input.base64 ? `data:image/${node.format};base64,${input.base64}` : undefined),
              }
            : input.action === 'crop'
              ? { crop: input.crop }
              : { crop: undefined };
      return {
        document: {
          ...document,
          nodes: document.nodes.map((n) =>
            n.id === node.id && n.kind === 'image' ? { ...n, ...patch } : n,
          ),
        },
      };
    }),

  traceImage: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: z.string().optional(),
        base64: z
          .string()
          .max(24 * 1024 * 1024)
          .optional(),
        options: traceOptionsInput,
        expand: z.boolean().default(true),
        keepSource: z.boolean().default(false),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const source = input.nodeId
        ? imageNodes(document).find((n) => n.id === input.nodeId)
        : undefined;
      const base64 =
        input.base64 ?? /^data:image\/[a-z]+;base64,(.*)$/.exec(source?.src ?? '')?.[1];
      if (!base64) throw new Error('Trace needs an embedded placed image or base64 pixels');
      const pixels = await decodePixels(base64);
      const rect = source
        ? { x: source.x, y: source.y, width: source.width, height: source.height }
        : { x: 60, y: 60, width: 480, height: (480 * pixels.height) / pixels.width };
      const result = tracePixels(
        pixels.data,
        pixels.width,
        pixels.height,
        rect,
        resolveTraceOptions(input.options, document),
      );
      if (!input.expand)
        return { document, ...result, nodes: undefined, previewNodes: result.nodes };
      const nodes = document.nodes.filter((n) => input.keepSource || !source || n.id !== source.id);
      const group: VectorNode = {
        kind: 'group',
        id: newId('trace-group'),
        name: `Image Trace (${result.palette.length} colours)`,
        children: result.nodes,
        appearance: { ...defaultAppearance(), items: [] },
        visible: true,
        locked: false,
      };
      return {
        document: { ...document, nodes: [...nodes, group] },
        palette: result.palette,
        regionCount: result.regionCount,
        anchorCount: result.anchorCount,
        groupId: group.id,
      };
    }),

  perspectiveAttach: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: z.string(),
        plane: z.enum(['left', 'right', 'horizontal']).optional(),
        preset: z.enum(['one-point', 'two-point', 'three-point']).optional(),
      }),
    )
    .mutation(({ input }) => {
      const document = doc(input);
      const grid = input.preset
        ? { ...document.perspective, ...PERSPECTIVE_PRESETS[input.preset], visible: true }
        : document.perspective;
      const node = findNode(document, input.nodeId);
      if (!node) throw new Error('Object not found');
      const attached = attachToPlane(
        node,
        grid,
        input.plane ?? grid.activePlane,
        document.artboards[0]!,
      );
      return {
        document: {
          ...document,
          perspective: grid,
          nodes: document.nodes.map((n) => (n.id === node.id ? attached : n)),
        },
      };
    }),

  measure: protectedProcedure
    .input(
      z.object({
        p1: z.object({ x: z.number(), y: z.number() }),
        p2: z.object({ x: z.number(), y: z.number() }),
      }),
    )
    .query(({ input }) => measurePoints(input.p1, input.p2)),

  upsertDimension: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        dimension: z.object({
          id: z.string().optional(),
          kind: z.enum(['linear', 'angular', 'radius']),
          p1: z.object({ x: z.number(), y: z.number() }),
          p2: z.object({ x: z.number(), y: z.number() }),
          center: z.object({ x: z.number(), y: z.number() }).optional(),
          offset: z.number().default(28),
          precision: z.number().int().min(0).max(6).default(1),
          units: z.enum(['pt', 'mm', 'cm', 'in', 'px']).default('mm'),
          textOverride: z.string().max(100).optional(),
        }),
      }),
    )
    .mutation(({ input }) => {
      const document = doc(input);
      const existing = input.dimension.id
        ? document.dimensions.find((d) => d.id === input.dimension.id)
        : undefined;
      const spec: DimensionSpec = {
        ...input.dimension,
        id: existing?.id ?? newId('dimension'),
        nodeId: existing?.nodeId ?? newId('dimension-node'),
      };
      const artwork = dimensionArtwork(spec);
      return {
        document: {
          ...document,
          dimensions: existing
            ? document.dimensions.map((d) => (d.id === spec.id ? spec : d))
            : [...document.dimensions, spec],
          nodes: existing
            ? document.nodes.map((n) => (n.id === spec.nodeId ? artwork : n))
            : [...document.nodes, artwork],
        },
        dimension: spec,
      };
    }),

  variables: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        action: z.enum([
          'define',
          'bind',
          'delete',
          'capture',
          'apply',
          'duplicate-set',
          'rename-set',
          'delete-set',
        ]),
        variable: z
          .object({
            id: z.string().optional(),
            name: z.string().min(1).max(100),
            kind: z.enum(['visibility', 'text', 'linked-file', 'graph-data']),
            nodeId: z.string().optional(),
          })
          .optional(),
        dataSetId: z.string().optional(),
        dataSetName: z.string().max(100).optional(),
      }),
    )
    .mutation(({ input }) => {
      const document = doc(input);
      switch (input.action) {
        case 'define':
        case 'bind': {
          if (!input.variable) throw new Error('variable required');
          const variable = { ...input.variable, id: input.variable.id ?? newId('variable') };
          return {
            document: {
              ...document,
              variables: document.variables.some((v) => v.id === variable.id)
                ? document.variables.map((v) => (v.id === variable.id ? variable : v))
                : [...document.variables, variable],
            },
            variable,
          };
        }
        case 'delete':
          return {
            document: {
              ...document,
              variables: document.variables.filter((v) => v.id !== input.variable?.id),
            },
          };
        case 'capture': {
          const set = captureDataSet(
            document,
            input.dataSetName ?? `Data set ${document.dataSets.length + 1}`,
          );
          return { document: { ...document, dataSets: [...document.dataSets, set] }, dataSet: set };
        }
        case 'apply': {
          const set = document.dataSets.find((d) => d.id === input.dataSetId);
          if (!set) throw new Error('Data set not found');
          return { document: applyDataSet(document, set) };
        }
        case 'duplicate-set': {
          const set = document.dataSets.find((d) => d.id === input.dataSetId);
          if (!set) throw new Error('Data set not found');
          const copy = { ...set, id: newId('dataset'), name: `${set.name} copy` };
          return {
            document: { ...document, dataSets: [...document.dataSets, copy] },
            dataSet: copy,
          };
        }
        case 'rename-set':
          return {
            document: {
              ...document,
              dataSets: document.dataSets.map((d) =>
                d.id === input.dataSetId ? { ...d, name: input.dataSetName ?? d.name } : d,
              ),
            },
          };
        case 'delete-set':
          return {
            document: {
              ...document,
              dataSets: document.dataSets.filter((d) => d.id !== input.dataSetId),
            },
          };
      }
    }),

  variablesXml: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        action: z.enum(['export', 'import']),
        xml: z
          .string()
          .max(2 * 1024 * 1024)
          .optional(),
      }),
    )
    .mutation(({ input }) => {
      const document = doc(input);
      if (input.action === 'export') return { document, xml: exportVariablesXml(document) };
      if (!input.xml) throw new Error('xml required');
      const result = importVariablesXml(document, input.xml);
      return { document: result.document, variables: result.variables, dataSets: result.dataSets };
    }),

  batchExportDataSets: protectedProcedure
    .input(z.object({ document: documentInput, format: z.enum(['svg']).default('svg') }))
    .mutation(async ({ input }) => {
      const document = doc(input);
      const zip = new JSZip();
      const report: { dataSet: string; file: string }[] = [];
      for (const set of document.dataSets) {
        const applied = applyDataSet(document, set);
        const file = `${set.name.replace(/[^a-z0-9-_]+/gi, '-')}.svg`;
        zip.file(file, exportSvg(applied));
        report.push({ dataSet: set.name, file });
      }
      const base64 = await zip.generateAsync({ type: 'base64' });
      return { filename: 'data-sets.zip', base64, report };
    }),

  graph: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        action: z.enum(['create', 'update', 'transpose', 'expand', 'delete']),
        graphId: z.string().optional(),
        type: z
          .enum([
            'column',
            'stacked-column',
            'bar',
            'stacked-bar',
            'line',
            'area',
            'scatter',
            'pie',
            'radar',
          ])
          .default('column'),
        dataText: z.string().max(200000).optional(),
        legend: z.enum(['none', 'right', 'bottom']).optional(),
        design: z.enum(['flat', 'sliding', 'repeating']).optional(),
        valueAxisTitle: z.string().max(100).optional(),
        categoryAxisTitle: z.string().max(100).optional(),
      }),
    )
    .mutation(({ input }) => {
      const document = doc(input);
      if (input.action === 'create') {
        const parsed = parseGraphData(input.dataText ?? 'Category\tSeries 1\nA\t10\nB\t20');
        const result = createGraph(
          document,
          input.type as GraphType,
          parsed.data,
          parsed.categories,
          parsed.seriesNames,
        );
        return { document: result.document, graph: result.graph };
      }
      const spec = document.graphs.find((g) => g.id === input.graphId) ?? document.graphs[0];
      if (!spec) throw new Error('Graph not found');
      if (input.action === 'expand') {
        const nodes = document.nodes.flatMap((n) =>
          n.id === spec.nodeId && n.kind === 'group' ? n.children : [n],
        );
        return {
          document: { ...document, nodes, graphs: document.graphs.filter((g) => g.id !== spec.id) },
          warning: 'Graph ungrouped to editable artwork; data link removed',
        };
      }
      if (input.action === 'delete')
        return {
          document: {
            ...document,
            nodes: document.nodes.filter((n) => n.id !== spec.nodeId),
            graphs: document.graphs.filter((g) => g.id !== spec.id),
          },
        };
      let next = spec;
      if (input.action === 'transpose') next = transposeGraphData(spec);
      else {
        const parsed = input.dataText ? parseGraphData(input.dataText) : null;
        next = {
          ...spec,
          type: input.type as GraphType,
          ...(parsed
            ? { data: parsed.data, categories: parsed.categories, seriesNames: parsed.seriesNames }
            : {}),
          ...(input.legend ? { legend: input.legend } : {}),
          ...(input.design ? { design: input.design } : {}),
          ...(input.valueAxisTitle !== undefined ? { valueAxisTitle: input.valueAxisTitle } : {}),
          ...(input.categoryAxisTitle !== undefined
            ? { categoryAxisTitle: input.categoryAxisTitle }
            : {}),
        };
      }
      return { document: regenerateGraph(document, next), graph: next };
    }),

  actions: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        action: z.enum([
          'save',
          'delete',
          'play',
          'play-step',
          'batch-data-sets',
          'export-set',
          'import-set',
        ]),
        actionDef: z
          .object({
            id: z.string().optional(),
            name: z.string().min(1).max(100),
            set: z.string().max(100).default('Default'),
            shortcut: z.string().max(40).optional(),
            steps: z
              .array(
                z.object({
                  type: z.enum(['op', 'menu', 'stop', 'path', 'conditional']),
                  op: z.string().max(60).optional(),
                  params: z
                    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
                    .optional(),
                  message: z.string().max(500).optional(),
                  condition: z
                    .enum(['has-selection', 'no-selection', 'has-text', 'document-nonempty'])
                    .optional(),
                  modal: z.boolean().optional(),
                }),
              )
              .max(500),
          })
          .optional(),
        actionId: z.string().optional(),
        selection: z.array(z.string()).max(10000).default([]),
        stepIndex: z.number().int().min(0).optional(),
        setName: z.string().max(100).optional(),
        setText: z
          .string()
          .max(2 * 1024 * 1024)
          .optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const find = (): ActionDef => {
        const found =
          document.actions.find((a) => a.id === input.actionId) ??
          (input.actionDef as ActionDef | undefined);
        if (!found) throw new Error('Action not found');
        return found;
      };
      switch (input.action) {
        case 'save': {
          if (!input.actionDef) throw new Error('actionDef required');
          const def: ActionDef = { ...input.actionDef, id: input.actionDef.id ?? newId('action') };
          return {
            document: {
              ...document,
              actions: document.actions.some((a) => a.id === def.id)
                ? document.actions.map((a) => (a.id === def.id ? def : a))
                : [...document.actions, def],
            },
            action: def,
          };
        }
        case 'delete':
          return {
            document: {
              ...document,
              actions: document.actions.filter((a) => a.id !== input.actionId),
            },
          };
        case 'play':
        case 'play-step': {
          const result = playAction(
            document,
            find(),
            input.selection,
            input.action === 'play-step' ? (input.stepIndex ?? 0) : undefined,
          );
          return {
            document: result.document,
            selection: result.selection,
            log: result.log,
            stopped: result.stopped,
          };
        }
        case 'batch-data-sets': {
          // Run the action over every data set, one SVG per set + error log.
          const action = find();
          const zip = new JSZip();
          const report: {
            dataSet: string;
            file?: string | undefined;
            error?: string | undefined;
            log: string[];
          }[] = [];
          for (const set of document.dataSets) {
            try {
              const applied = applyDataSet(document, set);
              const result = playAction(applied, action, input.selection);
              const file = `${set.name.replace(/[^a-z0-9-_]+/gi, '-')}.svg`;
              zip.file(file, exportSvg(result.document));
              report.push({ dataSet: set.name, file, log: result.log });
            } catch (error) {
              report.push({
                dataSet: set.name,
                error: error instanceof Error ? error.message : String(error),
                log: [],
              });
            }
          }
          return {
            filename: 'batch-action.zip',
            base64: await zip.generateAsync({ type: 'base64' }),
            report,
          };
        }
        case 'export-set':
          return { document, text: exportActionSet(document.actions, input.setName ?? 'Default') };
        case 'import-set': {
          if (!input.setText) throw new Error('setText required');
          const imported = importActionSet(input.setText);
          return {
            document: { ...document, actions: [...document.actions, ...imported] },
            imported: imported.length,
          };
        }
      }
    }),

  runScript: protectedProcedure
    .input(z.object({ document: documentInput, source: z.string().max(200000) }))
    .mutation(({ input }) => {
      const result = runScript(doc(input), input.source);
      return { document: result.document, log: result.log, errors: result.errors };
    }),
};
