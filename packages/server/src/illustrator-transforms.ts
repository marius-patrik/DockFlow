import { alignCatalogue } from '@dockflow/plugin-vector/functions/illustrator/align-catalogue';
import { alignObjects } from '@dockflow/plugin-vector/functions/illustrator/align-objects';
import { applyDialogTransform } from '@dockflow/plugin-vector/functions/illustrator/apply-dialog-transform';
import { applyTransformEach } from '@dockflow/plugin-vector/functions/illustrator/apply-transform-each';
import {
  applyBlendOptions,
  previewBlendOptions,
} from '@dockflow/plugin-vector/functions/illustrator/blend-options';
import {
  convertSpineAnchor,
  deleteSpineAnchor,
  hitTestSpine,
  insertSpineAnchor,
  insertSpineAnchorAtPoint,
  materialiseSpine,
  moveSpineAnchor,
  moveSpineHandle,
  nudgeSpineAnchor,
  spineOverlay,
} from '@dockflow/plugin-vector/functions/illustrator/blend-spine-edit';
import {
  blendAnchorHandles,
  resolveBlendToolClick,
  setBlendCorrespondence,
} from '@dockflow/plugin-vector/functions/illustrator/blend-tool';
import { distributeObjects } from '@dockflow/plugin-vector/functions/illustrator/distribute-objects';
import { editBlendSpine } from '@dockflow/plugin-vector/functions/illustrator/edit-blend-spine';
import {
  envelopeHandleDrag,
  envelopeHandles,
  resizeEnvelopeMesh,
  resolveEnvelopeEdit,
} from '@dockflow/plugin-vector/functions/illustrator/envelope-edit';
import { freeDistort } from '@dockflow/plugin-vector/functions/illustrator/free-distort';
import {
  applyFreeTransformBoxDrag,
  classifyFreeTransformPoint,
  type FreeTransformZone,
} from '@dockflow/plugin-vector/functions/illustrator/free-transform-box';
import {
  nodeBounds,
  normalizeDocument,
  type VectorDocument,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { parseUnitExpression } from '@dockflow/plugin-vector/functions/illustrator/parse-unit-expression';
import {
  applyPuppetPinEditToDocument,
  puppetPinHandles,
  resolvePuppetPinClick,
} from '@dockflow/plugin-vector/functions/illustrator/puppet-pin-edit';
import { puppetPinOrder } from '@dockflow/plugin-vector/functions/illustrator/puppet-pin-order';
import { recordTransform } from '@dockflow/plugin-vector/functions/illustrator/record-transform';
import {
  dragRepeatHandle,
  hitTestRepeatHandle,
  nudgeRepeatHandle,
  repeatOverlay,
} from '@dockflow/plugin-vector/functions/illustrator/repeat-canvas-edit';
import { repeatHandleDrag } from '@dockflow/plugin-vector/functions/illustrator/repeat-handle-drag';
import { repeatHandles } from '@dockflow/plugin-vector/functions/illustrator/repeat-handles';
import { applyScaleWithToggles } from '@dockflow/plugin-vector/functions/illustrator/scale-corners-effects';
import { snapToPixelGrid } from '@dockflow/plugin-vector/functions/illustrator/snap-to-pixel-grid';
import { transformAgain } from '@dockflow/plugin-vector/functions/illustrator/transform-again';
import {
  invokeTransformAgain,
  normalizeTransformAgainSession,
  recordSessionTransform,
  resolveTransformAgainKey,
  switchTransformAgainDocument,
  transformAgainMenuState,
} from '@dockflow/plugin-vector/functions/illustrator/transform-again-session';
import {
  formatTransformDialogFields,
  previewTransformDialog,
  resolveTransformDialogFields,
} from '@dockflow/plugin-vector/functions/illustrator/transform-dialog-fields';
import { transformEachPreview } from '@dockflow/plugin-vector/functions/illustrator/transform-each-preview';
import { transformFillsOnly } from '@dockflow/plugin-vector/functions/illustrator/transform-fills-only';
import { transformSnapHints } from '@dockflow/plugin-vector/functions/illustrator/transform-snap-hints';
import type {
  DialogTransform,
  ReferencePoint,
} from '@dockflow/plugin-vector/functions/illustrator/transform-system';
import {
  applyTransformToolDrag,
  resolveTransformToolClick,
  resolveTransformToolDrag,
} from '@dockflow/plugin-vector/functions/illustrator/transform-tool-drag';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/** Illustrator slice-26 procedures (parity §14 Transforms), auto-MCP. */
const documentInput = jsonObjectWithinBytes(16 * 1024 * 1024);
const doc = (input: { document: unknown }): VectorDocument => normalizeDocument(input.document);
const id = z.string().min(1).max(200);
const num = z.number().finite();
const vec = z.object({ x: num, y: num });
const dialogSpec = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('move'), dx: num, dy: num }),
  z.object({ kind: z.literal('rotate'), angle: num }),
  z.object({
    kind: z.literal('reflect'),
    axis: z.enum(['horizontal', 'vertical', 'angle']),
    angle: num.optional(),
  }),
  z.object({ kind: z.literal('scale'), scaleX: num, scaleY: num }),
  z.object({ kind: z.literal('shear'), angle: num, axis: z.enum(['horizontal', 'vertical']) }),
]);

export const illustratorTransformProcedures = {
  transformOp: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeIds: z.array(id).max(500),
        mode: z.enum(['dialog', 'each', 'each-preview', 'fills-only', 'free-distort']),
        spec: dialogSpec.optional(),
        pivot: vec.optional(),
        referencePoint: z.number().int().min(0).max(8).optional(),
        copy: z.boolean().optional(),
        scaleStrokes: z.boolean().optional(),
        each: z
          .object({
            dx: num.optional(),
            dy: num.optional(),
            scaleX: num.optional(),
            scaleY: num.optional(),
            rotate: num.optional(),
            reflectX: z.boolean().optional(),
            reflectY: z.boolean().optional(),
            random: z.boolean().optional(),
            seed: num.optional(),
          })
          .optional(),
        quad: z.array(vec).length(4).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      switch (input.mode) {
        case 'dialog': {
          const result = applyDialogTransform(
            document,
            input.nodeIds,
            (input.spec ?? { kind: 'move', dx: 0, dy: 0 }) as DialogTransform,
            {
              pivot: input.pivot,
              referencePoint: input.referencePoint as ReferencePoint | undefined,
              copy: input.copy,
              scaleStrokes: input.scaleStrokes,
            },
          );
          return { document: result.document, nodeIds: result.nodeIds, bounds: [] };
        }
        case 'each': {
          const result = applyTransformEach(document, input.nodeIds, {
            ...input.each,
            copy: input.copy,
          });
          return { document: result.document, nodeIds: result.nodeIds, bounds: [] };
        }
        case 'each-preview': {
          const preview = transformEachPreview(document, input.nodeIds, input.each ?? {});
          return { document, nodeIds: input.nodeIds, bounds: preview.bounds };
        }
        case 'fills-only':
          return {
            document: transformFillsOnly(
              document,
              input.nodeIds,
              (input.spec ?? { kind: 'rotate', angle: 0 }) as DialogTransform,
            ),
            nodeIds: input.nodeIds,
            bounds: [],
          };
        case 'free-distort': {
          const quad = input.quad as
            | [typeof vec._output, typeof vec._output, typeof vec._output, typeof vec._output]
            | undefined;
          return {
            document: quad ? freeDistort(document, input.nodeIds, quad) : document,
            nodeIds: input.nodeIds,
            bounds: [],
          };
        }
      }
    }),
  alignCatalogue: protectedProcedure
    .input(z.object({}).optional())
    .mutation(async () => alignCatalogue()),
  alignOp: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeIds: z.array(id).max(500),
        mode: z.enum(['align', 'distribute', 'pixel-snap']),
        alignMode: z.enum(['left', 'centre-x', 'right', 'top', 'centre-y', 'bottom']).optional(),
        axis: z.enum(['horizontal', 'vertical']).optional(),
        by: z.enum(['centres', 'edges']).optional(),
        spacing: num.optional(),
        target: z.enum(['selection', 'key-object', 'artboard']).optional(),
        keyNodeId: id.optional(),
        artboardId: id.optional(),
        bounds: z.enum(['geometric', 'preview', 'glyph']).optional(),
        pixelGrid: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const options = {
        target: input.target,
        keyNodeId: input.keyNodeId,
        artboardId: input.artboardId,
        bounds: input.bounds,
        pixelGrid: input.pixelGrid,
      };
      if (input.mode === 'align') {
        const result = alignObjects(document, input.nodeIds, input.alignMode ?? 'left', options);
        return { ...result, gap: null };
      }
      if (input.mode === 'distribute') {
        const result = distributeObjects(document, input.nodeIds, input.axis ?? 'horizontal', {
          ...options,
          by: input.by,
          spacing: input.spacing,
        });
        return { ...result, reference: null };
      }
      const result = snapToPixelGrid(document, input.nodeIds);
      return { ...result, reference: null, gap: null };
    }),
  transformHints: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        moving: z.object({ x: num, y: num, width: num, height: num }),
        excludeIds: z.array(id).max(500).default([]),
        threshold: num.min(0).max(100).default(4),
      }),
    )
    .mutation(async ({ input }) => ({
      hints: transformSnapHints(doc(input), input.moving, input.excludeIds, input.threshold),
    })),
  unitExpression: protectedProcedure
    .input(z.object({ expression: z.string().min(1).max(200), base: num.default(100) }))
    .mutation(async ({ input }) => ({
      value: parseUnitExpression(input.expression, input.base),
    })),
  transformContainer: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: id,
        mode: z.enum([
          'spine-move',
          'spine-add',
          'spine-delete',
          'repeat-handles',
          'repeat-drag',
          'puppet-order',
          'envelope-handles',
          'envelope-drag',
          'envelope-mesh-resize',
          'envelope-edit-contents',
          'envelope-edit-envelope',
        ]),
        rows: z.number().int().min(1).max(50).optional(),
        columns: z.number().int().min(1).max(50).optional(),
        index: z.number().int().min(0).max(10000).optional(),
        point: vec.optional(),
        handleId: z.string().max(50).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const node = document.nodes.find((n) => n.id === input.nodeId);
      let next = document;
      let handles: ReturnType<typeof repeatHandles> = [];
      let order: number[] = [];
      let envHandles: ReturnType<typeof envelopeHandles> = [];
      let contentNodeIds: string[] = [];
      let refusal: string | null = null;
      if (node?.kind === 'group' && node.blend && input.mode.startsWith('spine')) {
        const blend =
          input.mode === 'spine-move' && input.point
            ? editBlendSpine(node.blend, {
                kind: 'move-point',
                index: input.index ?? 0,
                to: input.point,
              })
            : input.mode === 'spine-add' && input.point
              ? editBlendSpine(node.blend, { kind: 'add-point', at: input.point })
              : editBlendSpine(node.blend, { kind: 'delete-point', index: input.index ?? 0 });
        next = {
          ...document,
          nodes: document.nodes.map((n) =>
            n.id === node.id && n.kind === 'group' ? { ...n, blend } : n,
          ),
        };
      }
      if (node?.kind === 'group' && node.repeat) {
        const bounds = nodeBounds(node);
        if (input.mode === 'repeat-handles') handles = repeatHandles(node.repeat, bounds);
        if (input.mode === 'repeat-drag' && input.point && input.handleId) {
          const repeat = {
            ...node.repeat,
            ...repeatHandleDrag(node.repeat, bounds, input.handleId, input.point),
          };
          next = {
            ...document,
            nodes: document.nodes.map((n) =>
              n.id === node.id && n.kind === 'group' ? { ...n, repeat } : n,
            ),
          };
          handles = repeatHandles(repeat, bounds);
        }
      }
      if (input.mode === 'puppet-order' && node) {
        const effect = node.appearance.effects?.find((e) => e.kind === 'puppet-warp');
        if (effect?.kind === 'puppet-warp') order = puppetPinOrder(effect.pins);
      }
      if (node?.kind === 'group' && node.envelope && input.mode.startsWith('envelope')) {
        const bounds = nodeBounds(node);
        const applyEnvelope = (envelope: typeof node.envelope) => {
          next = {
            ...document,
            nodes: document.nodes.map((n) =>
              n.id === node.id && n.kind === 'group' ? { ...n, envelope } : n,
            ),
          };
        };
        if (input.mode === 'envelope-handles') envHandles = envelopeHandles(node.envelope, bounds);
        if (input.mode === 'envelope-drag') {
          if (input.point && input.handleId) {
            const result = envelopeHandleDrag(node.envelope, bounds, input.handleId, input.point);
            refusal = result.refusal;
            envHandles = result.handles;
            if (!result.refusal) applyEnvelope(result.envelope);
          } else refusal = 'envelope-drag needs handleId and point';
        }
        if (input.mode === 'envelope-mesh-resize') {
          const result = resizeEnvelopeMesh(
            node.envelope,
            input.rows ?? node.envelope.rows,
            input.columns ?? node.envelope.columns,
          );
          refusal = result.refusal;
          if (!result.refusal) {
            applyEnvelope(result.envelope);
            envHandles = envelopeHandles(result.envelope, bounds);
          }
        }
        if (input.mode === 'envelope-edit-contents' || input.mode === 'envelope-edit-envelope') {
          const result = resolveEnvelopeEdit(
            document,
            node.id,
            input.mode === 'envelope-edit-contents' ? 'contents' : 'envelope',
            bounds,
          );
          refusal = result.refusal;
          contentNodeIds = result.contentNodeIds;
          envHandles = result.handles;
        }
      } else if (input.mode.startsWith('envelope')) {
        refusal = `node is not an envelope: ${input.nodeId}`;
      }
      return {
        document: next,
        handles,
        order,
        envelopeHandles: envHandles,
        contentNodeIds,
        refusal,
      };
    }),
  transformAgain: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeIds: z.array(id).max(500),
        spec: dialogSpec,
        copy: z.boolean().optional(),
        scaleStrokes: z.boolean().optional(),
        transformFills: z.boolean().optional(),
        pivot: vec.optional(),
        referencePoint: z.number().int().min(0).max(8).optional(),
        times: z.number().int().min(1).max(100).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const last = recordTransform(input.spec as DialogTransform, {
        copy: input.copy,
        scaleStrokes: input.scaleStrokes,
        transformFills: input.transformFills,
        pivot: input.pivot,
        referencePoint: input.referencePoint as ReferencePoint | undefined,
      });
      return transformAgain(doc(input), input.nodeIds, last, input.times ?? 1);
    }),
  blendOptions: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: id,
        mode: z.enum(['preview', 'apply']).default('preview'),
        spacing: z.string().max(50).optional(),
        steps: z.union([z.string().max(50), num]).optional(),
        distance: z.union([z.string().max(200), num]).optional(),
        orientation: z.string().max(50).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const fields = {
        spacing: input.spacing,
        steps: input.steps,
        distance: input.distance,
        orientation: input.orientation,
      };
      const result =
        input.mode === 'apply'
          ? applyBlendOptions(doc(input), input.nodeId, fields)
          : previewBlendOptions(doc(input), input.nodeId, fields);
      return result.ok
        ? {
            ok: true as const,
            document: result.document,
            spec: result.spec,
            preview: result.preview,
            warnings: result.warnings,
            refusal: null,
            errors: [],
          }
        : {
            ok: false as const,
            document: result.document,
            spec: null,
            preview: null,
            warnings: [],
            refusal: result.refusal,
            errors: result.errors,
          };
    }),
  transformDialog: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeIds: z.array(id).max(500),
        kind: z.enum(['move', 'rotate', 'reflect', 'scale', 'shear']),
        mode: z.enum(['resolve', 'preview', 'apply', 'format']).default('preview'),
        fields: z
          .object({
            horizontal: z.string().max(200).optional(),
            vertical: z.string().max(200).optional(),
            distance: z.string().max(200).optional(),
            angle: z.string().max(200).optional(),
            axis: z.string().max(50).optional(),
            scaleX: z.string().max(200).optional(),
            scaleY: z.string().max(200).optional(),
            uniform: z.boolean().optional(),
            uniformScale: z.string().max(200).optional(),
            copy: z.boolean().optional(),
            scaleStrokes: z.boolean().optional(),
            transformFills: z.boolean().optional(),
          })
          .default({}),
        spec: dialogSpec.optional(),
        pivot: vec.optional(),
        referencePoint: z.number().int().min(0).max(8).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const placement = {
        pivot: input.pivot,
        referencePoint: input.referencePoint as ReferencePoint | undefined,
      };
      if (input.mode === 'format') {
        return {
          ok: input.spec !== undefined,
          refusal: input.spec ? null : 'spec-required',
          errors: [],
          spec: input.spec ?? null,
          derived: {},
          fields: input.spec ? formatTransformDialogFields(input.spec as DialogTransform) : {},
          bounds: [],
          union: null,
          document,
          nodeIds: input.nodeIds,
        };
      }
      if (input.mode === 'preview') {
        const preview = previewTransformDialog(
          document,
          input.nodeIds,
          input.kind,
          input.fields,
          placement,
        );
        return { ...preview, fields: input.fields, document, nodeIds: input.nodeIds };
      }
      const resolution = resolveTransformDialogFields(input.kind, input.fields, placement);
      if (!resolution.ok || input.mode === 'resolve') {
        return {
          ok: resolution.ok,
          refusal: resolution.ok ? null : 'invalid-fields',
          errors: resolution.errors,
          spec: resolution.spec,
          derived: resolution.derived,
          fields: input.fields,
          bounds: [],
          union: null,
          document,
          nodeIds: input.nodeIds,
        };
      }
      const applied = applyDialogTransform(
        document,
        input.nodeIds,
        resolution.spec,
        resolution.options,
      );
      return {
        ok: applied.nodeIds.length > 0,
        refusal: applied.nodeIds.length > 0 ? null : 'selection-not-found',
        errors: [],
        spec: resolution.spec,
        derived: resolution.derived,
        fields: input.fields,
        bounds: [],
        union: null,
        document: applied.document,
        nodeIds: applied.nodeIds,
      };
    }),
  blendTool: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        mode: z.enum(['click', 'handles', 'set-correspondence']),
        click: z
          .object({
            nodeId: id,
            anchor: z
              .object({
                subpath: z.number().int().min(0).max(10000),
                anchor: z.number().int().min(0).max(100000),
              })
              .nullable()
              .optional(),
          })
          .optional(),
        pending: z
          .object({
            nodeId: id,
            anchor: z
              .object({
                subpath: z.number().int().min(0).max(10000),
                anchor: z.number().int().min(0).max(100000),
              })
              .nullable()
              .optional(),
          })
          .nullable()
          .optional(),
        blendId: id.optional(),
        correspondence: z
          .object({
            first: z.object({
              subpath: z.number().int().min(0).max(10000),
              anchor: z.number().int().min(0).max(100000),
            }),
            second: z.object({
              subpath: z.number().int().min(0).max(10000),
              anchor: z.number().int().min(0).max(100000),
            }),
          })
          .nullable()
          .optional(),
        spec: z
          .object({
            spacing: z.enum(['smooth-color', 'specified-steps', 'specified-distance']).optional(),
            steps: z.number().int().min(0).max(1000).optional(),
            distance: num.min(0).max(100000).optional(),
            orientation: z.enum(['page', 'path']).optional(),
          })
          .optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      if (input.mode === 'handles')
        return {
          document,
          handles: input.click ? blendAnchorHandles(document, input.click.nodeId) : [],
          state: 'handles',
          refusal: null,
          pending: null,
          blendId: null,
          correspondence: null,
        };
      if (input.mode === 'set-correspondence') {
        const result = setBlendCorrespondence(
          document,
          input.blendId ?? '',
          input.correspondence ?? null,
        );
        return result.ok
          ? {
              document: result.document,
              handles: [],
              state: 'correspondence-set',
              refusal: null,
              pending: null,
              blendId: input.blendId ?? null,
              correspondence: input.correspondence ?? null,
            }
          : {
              document,
              handles: [],
              state: 'refused',
              refusal: result.refusal,
              pending: null,
              blendId: input.blendId ?? null,
              correspondence: null,
            };
      }
      if (!input.click)
        return {
          document,
          handles: [],
          state: 'refused',
          refusal: 'blend tool: click is required',
          pending: input.pending ?? null,
          blendId: null,
          correspondence: null,
        };
      const result = resolveBlendToolClick(
        document,
        input.pending ?? null,
        input.click,
        input.spec,
      );
      if (!result.ok)
        return {
          document,
          handles: [],
          state: 'refused',
          refusal: result.refusal,
          pending: result.pending,
          blendId: null,
          correspondence: null,
        };
      return result.state === 'awaiting-second'
        ? {
            document,
            handles: [],
            state: result.state,
            refusal: null,
            pending: result.pending,
            blendId: null,
            correspondence: null,
          }
        : {
            document: result.document,
            handles: [],
            state: result.state,
            refusal: null,
            pending: null,
            blendId: result.blendId,
            correspondence: result.correspondence,
          };
    }),
  freeTransformBox: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeIds: z.array(id).max(500),
        bounds: z.object({ x: num, y: num, width: num, height: num }),
        zone: z.discriminatedUnion('kind', [
          z.object({ kind: z.literal('move') }),
          z.object({
            kind: z.literal('scale-corner'),
            corner: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
          }),
          z.object({
            kind: z.literal('scale-edge'),
            edge: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
          }),
          z.object({
            kind: z.literal('rotate'),
            corner: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
          }),
          z.object({ kind: z.literal('outside') }),
        ]),
        start: vec,
        current: vec,
        shift: z.boolean().optional(),
        alt: z.boolean().optional(),
        scaleStrokes: z.boolean().optional(),
        classifyAt: vec.optional(),
        tolerance: num.min(0).max(1000).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const result = applyFreeTransformBoxDrag(doc(input), input.nodeIds, {
        bounds: input.bounds,
        zone: input.zone as FreeTransformZone,
        start: input.start,
        current: input.current,
        modifiers: { shift: input.shift, alt: input.alt },
        scaleStrokes: input.scaleStrokes,
      });
      return {
        ...result,
        hit: input.classifyAt
          ? classifyFreeTransformPoint(input.bounds, input.classifyAt, input.tolerance)
          : null,
      };
    }),
  transformToolDrag: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeIds: z.array(id).max(500),
        tool: z.enum(['rotate', 'reflect', 'scale', 'shear', 'free-transform']),
        pivot: vec,
        start: vec,
        current: vec,
        modifiers: z
          .object({
            shift: z.boolean().optional(),
            alt: z.boolean().optional(),
            ctrl: z.boolean().optional(),
          })
          .optional(),
        bounds: z.object({ x: num, y: num, width: num, height: num }).optional(),
        corner: z.number().int().min(0).max(3).optional(),
        scaleStrokes: z.boolean().optional(),
        /** preview resolves without committing; click resolves Alt-click. */
        mode: z.enum(['apply', 'preview', 'click']).default('apply'),
      }),
    )
    .mutation(async ({ input }) => {
      const drag = {
        tool: input.tool,
        pivot: input.pivot,
        start: input.start,
        current: input.current,
        modifiers: input.modifiers,
        bounds: input.bounds,
        corner: input.corner,
        scaleStrokes: input.scaleStrokes,
      };
      if (input.mode === 'click') {
        return {
          document: doc(input),
          nodeIds: input.nodeIds,
          resolution: resolveTransformToolDrag(drag),
          click: resolveTransformToolClick(
            input.tool,
            input.current,
            input.pivot,
            input.modifiers?.alt ?? false,
          ),
        };
      }
      if (input.mode === 'preview') {
        return {
          document: doc(input),
          nodeIds: input.nodeIds,
          resolution: resolveTransformToolDrag(drag),
          click: null,
        };
      }
      const result = applyTransformToolDrag(doc(input), input.nodeIds, drag);
      return { ...result, click: null };
    }),
  puppetPin: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: id,
        mode: z.enum(['handles', 'click', 'add', 'move', 'delete', 'reset', 'depth', 'clear']),
        /** Document coords for click; normalised bounds coords for add/move. */
        point: vec.optional(),
        index: z.number().int().min(0).max(10000).optional(),
        alt: z.boolean().optional(),
        shift: z.boolean().optional(),
        radius: num.min(0).max(200).optional(),
        direction: z.enum(['forward', 'backward', 'front', 'back']).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const node = document.nodes.find((n) => n.id === input.nodeId);
      const effect = node?.appearance.effects?.find((e) => e.kind === 'puppet-warp');
      const pins = effect?.kind === 'puppet-warp' ? effect.pins : [];
      const bounds = node ? nodeBounds(node) : { x: 0, y: 0, width: 0, height: 0 };
      if (input.mode === 'handles')
        return {
          document,
          handles: puppetPinHandles(pins, bounds),
          index: null,
          action: 'handles',
          refusal: node ? null : 'node-not-found',
        };
      if (input.mode === 'click') {
        const click = resolvePuppetPinClick(pins, bounds, input.point ?? { x: 0, y: 0 }, {
          alt: input.alt,
          radius: input.radius,
        });
        if (click.action === 'add' && click.at) {
          const applied = applyPuppetPinEditToDocument(document, input.nodeId, {
            kind: 'add',
            at: click.at,
          });
          return { ...applied, action: click.action };
        }
        if (click.action === 'delete' && click.index !== null) {
          const applied = applyPuppetPinEditToDocument(document, input.nodeId, {
            kind: 'delete',
            index: click.index,
          });
          return { ...applied, action: click.action };
        }
        return {
          document,
          handles: puppetPinHandles(pins, bounds),
          index: click.index,
          action: click.action,
          refusal: click.refusal,
        };
      }
      const edit =
        input.mode === 'add'
          ? ({ kind: 'add', at: input.point ?? { x: 0.5, y: 0.5 } } as const)
          : input.mode === 'move'
            ? ({
                kind: 'move',
                index: input.index ?? 0,
                to: input.point ?? { x: 0.5, y: 0.5 },
                shift: input.shift,
              } as const)
            : input.mode === 'depth'
              ? ({
                  kind: 'depth',
                  index: input.index ?? 0,
                  direction: input.direction ?? 'forward',
                } as const)
              : input.mode === 'clear'
                ? ({ kind: 'clear' } as const)
                : input.mode === 'delete'
                  ? ({ kind: 'delete', index: input.index ?? 0 } as const)
                  : ({ kind: 'reset', index: input.index ?? 0 } as const);
      const applied = applyPuppetPinEditToDocument(document, input.nodeId, edit);
      return { ...applied, action: input.mode };
    }),
  blendSpineEdit: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: id,
        mode: z.enum([
          'overlay',
          'hit',
          'move-anchor',
          'move-handle',
          'insert',
          'insert-at-point',
          'delete',
          'convert',
          'nudge',
        ]),
        index: z.number().int().min(0).max(10000).optional(),
        side: z.enum(['in', 'out']).optional(),
        point: vec.optional(),
        t: num.min(0).max(1).optional(),
        tolerance: num.min(0).max(100).optional(),
        convertTo: z.enum(['smooth', 'corner']).optional(),
        dx: num.optional(),
        dy: num.optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const node = document.nodes.find((n) => n.id === input.nodeId);
      if (node?.kind !== 'group' || !node.blend) {
        return {
          document,
          overlay: null,
          hit: null,
          refusal: 'node is not a blend container' as string | null,
        };
      }
      const centreOf = (child: (typeof node.children)[number]) => {
        const b = nodeBounds(child);
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      };
      const first = node.children[0];
      const last = node.children.at(-1);
      const spec =
        first && last ? materialiseSpine(node.blend, centreOf(first), centreOf(last)) : node.blend;
      if (input.mode === 'overlay') {
        return { document, overlay: spineOverlay(spec), hit: null, refusal: null };
      }
      if (input.mode === 'hit') {
        return {
          document,
          overlay: spineOverlay(spec),
          hit: input.point ? hitTestSpine(spec, input.point, input.tolerance) : null,
          refusal: null,
        };
      }
      const index = input.index ?? 0;
      const result =
        input.mode === 'move-anchor' && input.point
          ? moveSpineAnchor(spec, index, input.point)
          : input.mode === 'move-handle' && input.point
            ? moveSpineHandle(spec, index, input.side ?? 'out', input.point)
            : input.mode === 'insert'
              ? insertSpineAnchor(spec, index, input.t ?? 0.5)
              : input.mode === 'insert-at-point' && input.point
                ? insertSpineAnchorAtPoint(spec, input.point, input.tolerance)
                : input.mode === 'delete'
                  ? deleteSpineAnchor(spec, index)
                  : input.mode === 'convert'
                    ? convertSpineAnchor(spec, index, input.convertTo ?? 'smooth')
                    : nudgeSpineAnchor(spec, index, input.dx ?? 0, input.dy ?? 0);
      if (!result.ok) {
        return { document, overlay: spineOverlay(spec), hit: null, refusal: result.reason };
      }
      const next = {
        ...document,
        nodes: document.nodes.map((n) =>
          n.id === node.id && n.kind === 'group' ? { ...n, blend: result.spec } : n,
        ),
      };
      return { document: next, overlay: spineOverlay(result.spec), hit: null, refusal: null };
    }),
  repeatCanvasEdit: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: id,
        mode: z.enum(['overlay', 'hit', 'drag', 'nudge']),
        handleId: z.string().min(1).max(50).optional(),
        point: vec.optional(),
        tolerance: num.min(0).max(100).optional(),
        steps: z.number().int().min(-1000).max(1000).optional(),
        shift: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const node = document.nodes.find((n) => n.id === input.nodeId);
      if (node?.kind !== 'group' || !node.repeat) {
        return {
          document,
          overlay: null,
          hit: null,
          refusal: 'node is not a repeat container' as string | null,
        };
      }
      const bounds = nodeBounds(node);
      const spec = node.repeat;
      if (input.mode === 'overlay') {
        return { document, overlay: repeatOverlay(spec, bounds), hit: null, refusal: null };
      }
      if (input.mode === 'hit') {
        return {
          document,
          overlay: repeatOverlay(spec, bounds),
          hit: input.point ? hitTestRepeatHandle(spec, bounds, input.point, input.tolerance) : null,
          refusal: null,
        };
      }
      const result =
        input.mode === 'drag' && input.point && input.handleId
          ? dragRepeatHandle(spec, bounds, input.handleId, input.point, { shift: input.shift })
          : input.mode === 'nudge' && input.handleId
            ? nudgeRepeatHandle(spec, input.handleId, input.steps ?? 1, { shift: input.shift })
            : { ok: false as const, refusal: 'missing-handle-or-point' };
      if (!result.ok) {
        return {
          document,
          overlay: repeatOverlay(spec, bounds),
          hit: null,
          refusal: result.refusal as string | null,
        };
      }
      const next = {
        ...document,
        nodes: document.nodes.map((n) =>
          n.id === node.id && n.kind === 'group' ? { ...n, repeat: result.spec } : n,
        ),
      };
      return {
        document: next,
        overlay: repeatOverlay(result.spec, bounds),
        hit: null,
        refusal: null,
      };
    }),
  transformAgainSession: protectedProcedure
    .input(
      z.object({
        session: z.unknown(),
        action: z.enum(['record', 'menu', 'key', 'invoke', 'switch-document']),
        document: documentInput.optional(),
        documentId: z.string().max(200).nullable().optional(),
        nodeIds: z.array(id).max(500).default([]),
        spec: dialogSpec.optional(),
        copy: z.boolean().optional(),
        scaleStrokes: z.boolean().optional(),
        transformFills: z.boolean().optional(),
        pivot: vec.optional(),
        referencePoint: z.number().int().min(0).max(8).optional(),
        times: z.number().int().min(1).max(100).optional(),
        key: z
          .object({
            key: z.string().max(20),
            ctrlKey: z.boolean().optional(),
            metaKey: z.boolean().optional(),
            altKey: z.boolean().optional(),
            shiftKey: z.boolean().optional(),
            repeat: z.boolean().optional(),
            targetKind: z
              .enum(['canvas', 'input', 'textarea', 'content-editable', 'other'])
              .optional(),
          })
          .optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const session = normalizeTransformAgainSession(input.session);
      switch (input.action) {
        case 'record': {
          if (!input.spec) {
            return {
              session,
              recorded: false,
              refusal: 'missing-spec',
              menu: transformAgainMenuState(session, input.nodeIds.length),
              resolution: null,
              result: null,
            };
          }
          const recorded = recordSessionTransform(session, input.spec as DialogTransform, {
            copy: input.copy,
            scaleStrokes: input.scaleStrokes,
            transformFills: input.transformFills,
            pivot: input.pivot,
            referencePoint: input.referencePoint as ReferencePoint | undefined,
          });
          return {
            session: recorded.session,
            recorded: recorded.recorded,
            refusal: recorded.refusal,
            menu: transformAgainMenuState(recorded.session, input.nodeIds.length),
            resolution: null,
            result: null,
          };
        }
        case 'switch-document': {
          const next = switchTransformAgainDocument(session, input.documentId ?? null);
          return {
            session: next,
            recorded: false,
            refusal: null,
            menu: transformAgainMenuState(next, input.nodeIds.length),
            resolution: null,
            result: null,
          };
        }
        case 'key':
          return {
            session,
            recorded: false,
            refusal: null,
            menu: transformAgainMenuState(session, input.nodeIds.length),
            resolution: input.key
              ? resolveTransformAgainKey(session, input.key, input.nodeIds.length)
              : { action: 'ignore' as const, reason: 'missing-key-event' },
            result: null,
          };
        case 'invoke': {
          const document = input.document ? doc({ document: input.document }) : null;
          if (!document) {
            return {
              session,
              recorded: false,
              refusal: 'missing-document',
              menu: transformAgainMenuState(session, input.nodeIds.length),
              resolution: null,
              result: null,
            };
          }
          const invoked = invokeTransformAgain(session, document, input.nodeIds, input.times ?? 1);
          return {
            session: invoked.session,
            recorded: false,
            refusal: invoked.result.refusal,
            menu: transformAgainMenuState(invoked.session, invoked.result.nodeIds.length),
            resolution: null,
            result: invoked.result,
          };
        }
        case 'menu':
          return {
            session,
            recorded: false,
            refusal: null,
            menu: transformAgainMenuState(session, input.nodeIds.length),
            resolution: null,
            result: null,
          };
      }
    }),

  scaleCornersEffects: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeIds: z.array(id).max(500),
        scaleX: num,
        scaleY: num,
        pivot: vec.optional(),
        referencePoint: z.number().int().min(0).max(8).optional(),
        copy: z.boolean().optional(),
        scaleStrokes: z.boolean().optional(),
        scaleCorners: z.boolean().optional(),
        scaleEffects: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) =>
      applyScaleWithToggles(
        doc(input),
        input.nodeIds,
        { kind: 'scale', scaleX: input.scaleX, scaleY: input.scaleY },
        {
          pivot: input.pivot,
          referencePoint: input.referencePoint as ReferencePoint | undefined,
          copy: input.copy,
          scaleStrokes: input.scaleStrokes,
          scaleCorners: input.scaleCorners,
          scaleEffects: input.scaleEffects,
        },
      ),
    ),
};
