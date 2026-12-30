import { applySavedSelection } from '@dockflow/plugin-vector/functions/illustrator/apply-saved-selection';
import { applyTransformSpec } from '@dockflow/plugin-vector/functions/illustrator/apply-transform-spec';
import { boundingBoxHandles } from '@dockflow/plugin-vector/functions/illustrator/bounding-box-handles';
import { boundingBoxHit } from '@dockflow/plugin-vector/functions/illustrator/bounding-box-hit';
import { boundingBoxTransform } from '@dockflow/plugin-vector/functions/illustrator/bounding-box-transform';
import { boundsMovingPoints } from '@dockflow/plugin-vector/functions/illustrator/bounds-moving-points';
import { boundsOf } from '@dockflow/plugin-vector/functions/illustrator/bounds-of';
import { copyNodes } from '@dockflow/plugin-vector/functions/illustrator/copy-nodes';
import { cutNodes } from '@dockflow/plugin-vector/functions/illustrator/cut-nodes';
import { defaultMagicWand } from '@dockflow/plugin-vector/functions/illustrator/default-magic-wand';
import { deleteAnchors } from '@dockflow/plugin-vector/functions/illustrator/delete-anchors';
import { deleteNodes } from '@dockflow/plugin-vector/functions/illustrator/delete-nodes';
import { deleteSavedSelection } from '@dockflow/plugin-vector/functions/illustrator/delete-saved-selection';
import { deleteSegment } from '@dockflow/plugin-vector/functions/illustrator/delete-segment';
import { directHitTest } from '@dockflow/plugin-vector/functions/illustrator/direct-hit-test';
import { findByName } from '@dockflow/plugin-vector/functions/illustrator/find-by-name';
import { groupSelectionAscend } from '@dockflow/plugin-vector/functions/illustrator/group-selection-ascend';
import { hideSelected } from '@dockflow/plugin-vector/functions/illustrator/hide-selected';
import { hoverAnchor } from '@dockflow/plugin-vector/functions/illustrator/hover-anchor';
import { lassoSelect } from '@dockflow/plugin-vector/functions/illustrator/lasso-select';
import { lockSelected } from '@dockflow/plugin-vector/functions/illustrator/lock-selected';
import { magicWand } from '@dockflow/plugin-vector/functions/illustrator/magic-wand';
import { marqueeSelect } from '@dockflow/plugin-vector/functions/illustrator/marquee-select';
import {
  normalizeDocument,
  type VectorDocument,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { moveAnchors } from '@dockflow/plugin-vector/functions/illustrator/move-anchors';
import { moveDirectionHandle } from '@dockflow/plugin-vector/functions/illustrator/move-direction-handle';
import { moveSegment } from '@dockflow/plugin-vector/functions/illustrator/move-segment';
import { pasteClipboard } from '@dockflow/plugin-vector/functions/illustrator/paste-clipboard';
import { renameSavedSelection } from '@dockflow/plugin-vector/functions/illustrator/rename-saved-selection';
import { reselect } from '@dockflow/plugin-vector/functions/illustrator/reselect';
import { saveSelection } from '@dockflow/plugin-vector/functions/illustrator/save-selection';
import { selectAll } from '@dockflow/plugin-vector/functions/illustrator/select-all';
import { selectInverse } from '@dockflow/plugin-vector/functions/illustrator/select-inverse';
import { selectObject } from '@dockflow/plugin-vector/functions/illustrator/select-object';
import { selectOnActiveArtboard } from '@dockflow/plugin-vector/functions/illustrator/select-on-active-artboard';
import { selectSame } from '@dockflow/plugin-vector/functions/illustrator/select-same';
import { selectionHighlights } from '@dockflow/plugin-vector/functions/illustrator/selection-highlights';
import { selectionOverlay } from '@dockflow/plugin-vector/functions/illustrator/selection-overlay';
import { hitTest } from '@dockflow/plugin-vector/functions/illustrator/selection-transform-hit-test';
import { setSelectionTransform } from '@dockflow/plugin-vector/functions/illustrator/set-selection-transform';
import { showAll } from '@dockflow/plugin-vector/functions/illustrator/show-all';
import { smartSnap } from '@dockflow/plugin-vector/functions/illustrator/smart-snap';
import { snappedMoveDelta } from '@dockflow/plugin-vector/functions/illustrator/snapped-move-delta';
import { toggleAnchorRefs } from '@dockflow/plugin-vector/functions/illustrator/toggle-anchor-refs';
import { unlockAll } from '@dockflow/plugin-vector/functions/illustrator/unlock-all';
import { zoomToSelection } from '@dockflow/plugin-vector/functions/illustrator/zoom-to-selection';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/**
 * Illustrator slice-11 procedures (parity §5 selection & path editing):
 * every selection query/transform runs server-side over the shared pure
 * engine and auto-projects as an MCP tool (dockflow_illustrator_*).
 */
const documentInput = jsonObjectWithinBytes(16 * 1024 * 1024);
const doc = (input: { document: unknown }): VectorDocument => normalizeDocument(input.document);
const id = z.string().min(1).max(200);
const ids = z.array(id).max(10000);
const point = z.object({ x: z.number(), y: z.number() });
const rect = z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() });
const anchorRef = z.object({
  nodeId: id,
  subpath: z.number().int().min(0),
  anchor: z.number().int().min(0),
});
const base = { document: documentInput };

export const illustratorSelectionProcedures = {
  /** Select menu: all / active artboard / inverse / reselect. */
  selectMenu: protectedProcedure
    .input(
      z.object({
        ...base,
        mode: z.enum(['all', 'active-artboard', 'inverse', 'reselect', 'deselect']),
        currentIds: ids.optional(),
        previousIds: ids.optional(),
      }),
    )
    .query(({ input }) => {
      const document = doc(input);
      const nodeIds =
        input.mode === 'all'
          ? selectAll(document)
          : input.mode === 'active-artboard'
            ? selectOnActiveArtboard(document)
            : input.mode === 'inverse'
              ? selectInverse(document, input.currentIds ?? [])
              : input.mode === 'reselect'
                ? reselect(document, input.previousIds ?? [])
                : [];
      return { nodeIds };
    }),
  /** Select > Same by criterion against a reference object. */
  selectSame: protectedProcedure
    .input(
      z.object({
        ...base,
        referenceId: id,
        criterion: z.enum([
          'appearance',
          'appearance-attribute',
          'blending-mode',
          'fill-and-stroke',
          'fill-colour',
          'opacity',
          'stroke-colour',
          'stroke-weight',
          'graphic-style',
          'shape',
          'symbol-instance',
          'link-block-series',
        ]),
      }),
    )
    .query(({ input }) => ({
      nodeIds: selectSame(doc(input), input.referenceId, input.criterion),
    })),
  /** Select > Object by kind (text/brushes/clipping/stray/handles). */
  selectObject: protectedProcedure
    .input(
      z.object({
        ...base,
        criterion: z.enum([
          'all-text',
          'point-text',
          'area-text',
          'brushes',
          'clipping-masks',
          'stray-points',
          'direction-handles',
        ]),
      }),
    )
    .query(({ input }) => selectObject(doc(input), input.criterion)),
  /** Magic Wand with per-attribute tolerance options. */
  magicWand: protectedProcedure
    .input(
      z.object({
        ...base,
        referenceId: id,
        options: z
          .object({
            fillColour: z.boolean(),
            strokeColour: z.boolean(),
            strokeWeight: z.boolean(),
            opacity: z.boolean(),
            blendingMode: z.boolean(),
            tolerance: z.number().min(0).max(255),
          })
          .optional(),
      }),
    )
    .query(({ input }) => ({
      nodeIds: magicWand(doc(input), input.referenceId, input.options ?? defaultMagicWand()),
    })),
  /** Marquee / Lasso over objects or anchors. */
  selectRegion: protectedProcedure
    .input(
      z.object({
        ...base,
        rect: rect.optional(),
        polygon: z.array(point).max(10000).optional(),
        mode: z.enum(['objects', 'anchors']).optional(),
        contain: z.boolean().optional(),
      }),
    )
    .query(({ input }) => {
      const document = doc(input);
      if (input.polygon) return lassoSelect(document, input.polygon, input.mode ?? 'objects');
      return marqueeSelect(
        document,
        input.rect ?? { x: 0, y: 0, width: 0, height: 0 },
        input.mode ?? 'objects',
        input.contain ?? false,
      );
    }),
  /** Group Selection ascent + hit test + smart snap + highlights + find. */
  selectionQuery: protectedProcedure
    .input(
      z.object({
        ...base,
        nodeIds: ids.optional(),
        anchorSelection: z.array(anchorRef).max(10000).optional(),
        hitPoint: point.optional(),
        tolerance: z.number().min(0).max(1000).optional(),
        pathOnly: z.boolean().optional(),
        snapPoint: point.optional(),
        excludeIds: ids.optional(),
        groupHitId: id.optional(),
        currentSelectedId: id.nullable().optional(),
        findName: z.string().max(500).optional(),
        viewport: z.object({ width: z.number(), height: z.number() }).optional(),
      }),
    )
    .query(({ input }) => {
      const document = doc(input);
      const nodeIds = input.nodeIds ?? [];
      const bounds = boundsOf(document.nodes.filter((n) => nodeIds.includes(n.id)));
      return {
        bounds,
        handles: bounds ? boundingBoxHandles(bounds) : [],
        highlights: selectionHighlights(document, nodeIds, input.anchorSelection ?? []),
        hitId: input.hitPoint
          ? (hitTest(document, input.hitPoint, {
              tolerance: input.tolerance,
              pathOnly: input.pathOnly,
            })?.id ?? null)
          : null,
        snap: input.snapPoint
          ? smartSnap(document, input.snapPoint, input.tolerance ?? 6, input.excludeIds ?? [])
          : null,
        groupSelectionId: input.groupHitId
          ? groupSelectionAscend(document, input.groupHitId, input.currentSelectedId ?? null)
          : null,
        find: input.findName ? findByName(document, input.findName) : null,
        zoomView: input.viewport ? zoomToSelection(document, nodeIds, input.viewport) : null,
      };
    }),
  /** Saved selections: list / save / rename / delete / apply. */
  savedSelections: protectedProcedure
    .input(
      z.object({
        ...base,
        action: z.enum(['list', 'save', 'rename', 'delete', 'apply']),
        selectionId: id.optional(),
        name: z.string().max(200).optional(),
        nodeIds: ids.optional(),
      }),
    )
    .mutation(({ input }) => {
      let document = doc(input);
      let appliedIds: string[] = [];
      if (input.action === 'save')
        document = saveSelection(document, input.name ?? 'Selection', input.nodeIds ?? []);
      else if (input.action === 'rename' && input.selectionId)
        document = renameSavedSelection(document, input.selectionId, input.name ?? '');
      else if (input.action === 'delete' && input.selectionId)
        document = deleteSavedSelection(document, input.selectionId);
      else if (input.action === 'apply' && input.selectionId)
        appliedIds = applySavedSelection(document, input.selectionId);
      return { document, savedSelections: document.savedSelections, nodeIds: appliedIds };
    }),
  /** Lock/hide selected, unlock all, show all. */
  lockHide: protectedProcedure
    .input(
      z.object({
        ...base,
        action: z.enum(['lock-selected', 'hide-selected', 'unlock-all', 'show-all']),
        nodeIds: ids.optional(),
      }),
    )
    .mutation(({ input }) => {
      const document = doc(input);
      const next =
        input.action === 'lock-selected'
          ? lockSelected(document, input.nodeIds ?? [])
          : input.action === 'hide-selected'
            ? hideSelected(document, input.nodeIds ?? [])
            : input.action === 'unlock-all'
              ? unlockAll(document)
              : showAll(document);
      return { document: next };
    }),
  /** Delete objects / anchors / one segment; move direct-selected anchors. */
  deleteSelection: protectedProcedure
    .input(
      z.object({
        ...base,
        nodeIds: ids.optional(),
        anchors: z.array(anchorRef).max(10000).optional(),
        segment: z
          .object({
            nodeId: id,
            subpath: z.number().int().min(0),
            segment: z.number().int().min(0),
          })
          .optional(),
        moveAnchorsBy: point.optional(),
      }),
    )
    .mutation(({ input }) => {
      let document = doc(input);
      if (input.moveAnchorsBy && input.anchors)
        document = moveAnchors(
          document,
          input.anchors,
          input.moveAnchorsBy.x,
          input.moveAnchorsBy.y,
        );
      else if (input.segment)
        document = deleteSegment(
          document,
          input.segment.nodeId,
          input.segment.subpath,
          input.segment.segment,
        );
      else if (input.anchors && input.anchors.length > 0)
        document = deleteAnchors(document, input.anchors);
      else document = deleteNodes(document, input.nodeIds ?? []);
      return { document };
    }),
  /** Clipboard: copy / cut / paste front/back/in-place/offset. */
  clipboard: protectedProcedure
    .input(
      z.object({
        ...base,
        action: z.enum(['copy', 'cut', 'paste']),
        nodeIds: ids.optional(),
        mode: z.enum(['front', 'back', 'in-place', 'offset']).optional(),
        clipboard: z
          .object({
            nodes: z.array(z.record(z.string(), z.unknown())).max(10000),
            layers: z.array(z.record(z.string(), z.unknown())).max(1000),
          })
          .optional(),
      }),
    )
    .mutation(({ input }) => {
      const document = doc(input);
      if (input.action === 'copy')
        return { document, clipboard: copyNodes(document, input.nodeIds ?? []), nodeIds: [] };
      if (input.action === 'cut') {
        const result = cutNodes(document, input.nodeIds ?? []);
        return { document: result.document, clipboard: result.clipboard, nodeIds: [] };
      }
      const payload = normalizeDocument({
        name: document.name,
        nodes: input.clipboard?.nodes ?? [],
        layers: input.clipboard?.layers ?? [],
      });
      const result = pasteClipboard(
        document,
        { nodes: payload.nodes, layers: payload.layers },
        input.mode ?? 'front',
      );
      return { document: result.document, clipboard: null, nodeIds: result.nodeIds };
    }),
  /** Transform spec / Transform Again / bounding-box drag / numeric entry. */
  transformSelection: protectedProcedure
    .input(
      z.object({
        ...base,
        nodeIds: ids,
        spec: z
          .object({
            dx: z.number(),
            dy: z.number(),
            scaleX: z.number(),
            scaleY: z.number(),
            rotation: z.number(),
            shear: z.number(),
            copy: z.boolean(),
          })
          .optional(),
        boundingBox: z
          .object({
            handle: z.enum(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w', 'rotate']),
            point,
            alt: z.boolean().optional(),
            shift: z.boolean().optional(),
            ctrl: z.boolean().optional(),
            startPoint: point.optional(),
          })
          .optional(),
        numeric: z
          .object({
            x: z.number().optional(),
            y: z.number().optional(),
            width: z.number().optional(),
            height: z.number().optional(),
            rotation: z.number().optional(),
            shear: z.number().optional(),
            referencePoint: z.number().int().min(0).max(8).optional(),
          })
          .optional(),
        scaleStrokes: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => {
      const document = doc(input);
      if (input.numeric) {
        const { referencePoint, ...values } = input.numeric;
        return setSelectionTransform(document, input.nodeIds, values, referencePoint ?? 0);
      }
      let spec = input.spec;
      if (!spec && input.boundingBox) {
        const bounds = boundsOf(document.nodes.filter((n) => input.nodeIds.includes(n.id)));
        if (!bounds) return { document, nodeIds: [] };
        spec = boundingBoxTransform(bounds, input.boundingBox.handle, input.boundingBox.point, {
          alt: input.boundingBox.alt,
          shift: input.boundingBox.shift,
          ctrl: input.boundingBox.ctrl,
          startPoint: input.boundingBox.startPoint,
        });
      }
      if (!spec) return { document, nodeIds: input.nodeIds };
      return applyTransformSpec(document, input.nodeIds, spec, {
        scaleStrokes: input.scaleStrokes,
      });
    }),

  /** Direct selection query: anchor/handle/segment hit, hover, overlay. */
  directSelection: protectedProcedure
    .input(
      z.object({
        ...base,
        point: point.optional(),
        tolerance: z.number().min(0).max(1000).optional(),
        nodeIds: ids.optional(),
        anchorSelection: z.array(anchorRef).max(10000).optional(),
        bounds: rect.optional(),
      }),
    )
    .query(({ input }) => {
      const document = doc(input);
      const tolerance = input.tolerance ?? 6;
      return {
        hit: input.point ? directHitTest(document, input.point, tolerance) : null,
        hover: input.point ? hoverAnchor(document, input.point, tolerance) : null,
        overlay: selectionOverlay(document, input.nodeIds ?? [], input.anchorSelection ?? []),
        boundingBoxHit:
          input.bounds && input.point ? boundingBoxHit(input.bounds, input.point, tolerance) : null,
      };
    }),
  /** Direct edit: move anchors / segment / direction handle, snap delta. */
  directEdit: protectedProcedure
    .input(
      z.object({
        ...base,
        anchors: z.array(anchorRef).max(10000).optional(),
        toggleAnchors: z.array(anchorRef).max(10000).optional(),
        moveBy: point.optional(),
        segment: anchorRef.optional(),
        handle: z
          .object({
            ref: anchorRef,
            which: z.enum(['in', 'out']),
            to: point,
            breakHandles: z.boolean().optional(),
          })
          .optional(),
        snap: z
          .object({
            movingPoints: z.array(point).max(1000).optional(),
            bounds: rect.optional(),
            delta: point,
            tolerance: z.number().min(0).max(1000).optional(),
            excludeIds: ids.optional(),
          })
          .optional(),
      }),
    )
    .mutation(({ input }) => {
      let document = doc(input);
      const anchorSelection = input.toggleAnchors
        ? toggleAnchorRefs(input.anchors ?? [], input.toggleAnchors)
        : (input.anchors ?? []);
      let snapped: ReturnType<typeof snappedMoveDelta> | null = null;
      if (input.snap) {
        const movingPoints =
          input.snap.movingPoints ??
          (input.snap.bounds ? boundsMovingPoints(input.snap.bounds) : []);
        snapped = snappedMoveDelta(
          document,
          movingPoints,
          input.snap.delta,
          input.snap.tolerance ?? 6,
          input.snap.excludeIds ?? [],
        );
      }
      const delta = snapped?.delta ?? input.moveBy;
      if (input.handle) {
        document = moveDirectionHandle(
          document,
          input.handle.ref,
          input.handle.which,
          input.handle.to,
          { breakHandles: input.handle.breakHandles },
        );
      } else if (input.segment && delta) {
        document = moveSegment(document, input.segment, delta.x, delta.y);
      } else if (delta && anchorSelection.length > 0) {
        document = moveAnchors(document, anchorSelection, delta.x, delta.y);
      }
      return { document, anchorSelection, snapped };
    }),
};
