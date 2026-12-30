import { applyBrowserOp } from '@dockflow/client/lib/cad/apply-browser-op';
import { applyCloseChoice } from '@dockflow/client/lib/cad/apply-close-choice';
import { applyNamedViewOp } from '@dockflow/client/lib/cad/apply-named-view-op';
import { applySelectionSetOp } from '@dockflow/client/lib/cad/apply-selection-set-op';
import { applyVisibilityOp } from '@dockflow/client/lib/cad/apply-visibility-op';
import { browserTree } from '@dockflow/client/lib/cad/browser-tree';
import { closeDesignDecision } from '@dockflow/client/lib/cad/close-design-decision';
import { curvatureComb } from '@dockflow/client/lib/cad/curvature-comb';
import { cycleColour } from '@dockflow/client/lib/cad/cycle-colour';
import { explodedOffsets } from '@dockflow/client/lib/cad/exploded-offsets';
import { fitPose } from '@dockflow/client/lib/cad/fit-pose';
import { focalToFov } from '@dockflow/client/lib/cad/focal-to-fov';
import { gridSpacingForDistance } from '@dockflow/client/lib/cad/grid-spacing-for-distance';
import { hoverTooltip } from '@dockflow/client/lib/cad/hover-tooltip';
import { inspectMesh } from '@dockflow/client/lib/cad/inspect-mesh';
import { lassoSelect } from '@dockflow/client/lib/cad/lasso-select';
import { lookAtPose } from '@dockflow/client/lib/cad/look-at-pose';
import { markingMenu } from '@dockflow/client/lib/cad/marking-menu';
import { measureAngle } from '@dockflow/client/lib/cad/measure-angle';
import { measureDistance } from '@dockflow/client/lib/cad/measure-distance';
import { meshBounds } from '@dockflow/client/lib/cad/mesh-bounds';
import { minDistanceBetween } from '@dockflow/client/lib/cad/min-distance-between';
import { normalizeCadViewport } from '@dockflow/client/lib/cad/normalize-cad-viewport';
import { paintSelect } from '@dockflow/client/lib/cad/paint-select';
import { searchCadCommands } from '@dockflow/client/lib/cad/search-cad-commands';
import { sectionAnalysis } from '@dockflow/client/lib/cad/section-analysis';
import { shortcutBarCommands } from '@dockflow/client/lib/cad/shortcut-bar-commands';
import { spaceMouseStatus } from '@dockflow/client/lib/cad/space-mouse-status';
import { standardViewPose } from '@dockflow/client/lib/cad/standard-view-pose';
import { undercutAnalysis } from '@dockflow/client/lib/cad/undercut-analysis';
import { vertexCurvature } from '@dockflow/client/lib/cad/vertex-curvature';
import { viewCubePose } from '@dockflow/client/lib/cad/view-cube-pose';
import {
  CAD_DISPLAY_STYLES,
  CAD_SELECTION_FILTERS,
  CAD_STANDARD_VIEWS,
} from '@dockflow/client/lib/cad/viewport';
import { zebraBands } from '@dockflow/client/lib/cad/zebra-bands';
import type { CadDesign } from '@dockflow/client/lib/cad-types';
import { z } from 'zod';
import { designInput, num, viewportInput } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Viewport procedures (Fusion parity §2, slice 24; contract
 * .agents/notes/requirements/cad-viewport.md): catalogue, state resolution, named
 * views, visibility, selection sets, measure/inspect and section
 * analysis over the tessellated mesh. Auto-MCP
 * (dockflow_cad_viewport_*). SpaceMouse/lasso/marking-menu are
 * status-only in the catalogue, never faked.
 */

const vec3 = z.tuple([num, num, num]);
const meshInput = z.object({
  positions: z.array(num).max(300000),
  indices: z.array(z.number().int().min(0).max(1000000)).max(300000),
});

export const cadViewportRouter = t.router({
  catalogue: protectedProcedure.query(() => ({
    standardViews: CAD_STANDARD_VIEWS,
    displayStyles: CAD_DISPLAY_STYLES,
    selectionFilters: CAD_SELECTION_FILTERS,
    cycleColours: Array.from({ length: 10 }, (_, i) => cycleColour(i)),
    status: [spaceMouseStatus(false)],
  })),

  resolve: protectedProcedure
    .input(
      z.object({
        viewport: viewportInput.optional(),
        standardView: z
          .enum(['front', 'back', 'left', 'right', 'top', 'bottom', 'isometric', 'home'])
          .optional(),
        viewCube: z
          .tuple([
            z.number().int().min(-1).max(1),
            z.number().int().min(-1).max(1),
            z.number().int().min(-1).max(1),
          ])
          .optional(),
        lookAtNormal: vec3.optional(),
        fitBounds: z.object({ min: vec3, max: vec3 }).optional(),
      }),
    )
    .query(({ input }) => {
      const state = normalizeCadViewport(input.viewport);
      let pose = state.pose;
      if (input.standardView) pose = standardViewPose(input.standardView, pose, state.homePose);
      if (input.viewCube) pose = viewCubePose(input.viewCube, pose);
      if (input.lookAtNormal) pose = lookAtPose(input.lookAtNormal, pose);
      if (input.fitBounds) {
        const bounds = meshBounds([...input.fitBounds.min, ...input.fitBounds.max]);
        if (bounds) pose = fitPose(bounds, pose, focalToFov(state.focalLength));
      }
      return {
        state: { ...state, pose },
        fovDegrees: focalToFov(state.focalLength),
        gridSpacing: gridSpacingForDistance(pose.distance),
      };
    }),

  namedView: protectedProcedure
    .input(
      z.object({
        viewport: viewportInput.optional(),
        op: z.discriminatedUnion('op', [
          z.object({
            op: z.literal('save'),
            id: z.string().min(1).max(100),
            name: z.string().max(120),
            workspace: z.enum(['design', 'render', 'animation']).optional(),
          }),
          z.object({ op: z.literal('update'), id: z.string().min(1).max(100) }),
          z.object({ op: z.literal('delete'), id: z.string().min(1).max(100) }),
          z.object({ op: z.literal('recall'), id: z.string().min(1).max(100) }),
          z.object({ op: z.literal('set-home') }),
        ]),
      }),
    )
    .mutation(({ input }) => {
      const result = applyNamedViewOp(normalizeCadViewport(input.viewport), input.op);
      return { state: result.state, recalled: result.recalled ?? null };
    }),

  visibility: protectedProcedure
    .input(
      z.object({
        viewport: viewportInput.optional(),
        op: z.discriminatedUnion('op', [
          z.object({ op: z.literal('hide'), ids: z.array(z.string().max(200)).max(1000) }),
          z.object({ op: z.literal('show'), ids: z.array(z.string().max(200)).max(1000) }),
          z.object({
            op: z.literal('isolate'),
            ids: z.array(z.string().max(200)).max(1000),
            allIds: z.array(z.string().max(200)).max(1000),
          }),
          z.object({ op: z.literal('show-all') }),
          z.object({ op: z.literal('invert'), allIds: z.array(z.string().max(200)).max(1000) }),
        ]),
      }),
    )
    .mutation(({ input }) => ({
      state: applyVisibilityOp(normalizeCadViewport(input.viewport), input.op),
    })),

  selectionSet: protectedProcedure
    .input(
      z.object({
        viewport: viewportInput.optional(),
        op: z.discriminatedUnion('op', [
          z.object({
            op: z.literal('save'),
            id: z.string().min(1).max(100),
            name: z.string().max(120),
            memberIds: z.array(z.string().max(200)).max(1000),
          }),
          z.object({
            op: z.literal('add'),
            id: z.string().min(1).max(100),
            memberIds: z.array(z.string().max(200)).max(1000),
          }),
          z.object({
            op: z.literal('remove'),
            id: z.string().min(1).max(100),
            memberIds: z.array(z.string().max(200)).max(1000),
          }),
          z.object({ op: z.literal('delete'), id: z.string().min(1).max(100) }),
        ]),
      }),
    )
    .mutation(({ input }) => ({
      state: applySelectionSetOp(normalizeCadViewport(input.viewport), input.op),
    })),

  measure: protectedProcedure
    .input(
      z.object({
        mesh: meshInput.optional(),
        pointA: vec3.optional(),
        pointB: vec3.optional(),
        angleVertex: vec3.optional(),
        circleRadius: num.positive().optional(),
        pointsA: z.array(vec3).max(2000).optional(),
        pointsB: z.array(vec3).max(2000).optional(),
      }),
    )
    .query(({ input }) => ({
      distance: input.pointA && input.pointB ? measureDistance(input.pointA, input.pointB) : null,
      angle:
        input.pointA && input.pointB && input.angleVertex
          ? measureAngle(input.pointA, input.angleVertex, input.pointB)
          : null,
      circle: input.circleRadius
        ? { radius: input.circleRadius, diameter: input.circleRadius * 2 }
        : null,
      minDistance:
        input.pointsA && input.pointsB ? minDistanceBetween(input.pointsA, input.pointsB) : null,
      inspect: input.mesh ? inspectMesh(input.mesh.positions, input.mesh.indices) : null,
    })),

  section: protectedProcedure
    .input(
      z.object({
        mesh: meshInput,
        axis: z.enum(['x', 'y', 'z']),
        offset: num,
      }),
    )
    .query(({ input }) =>
      sectionAnalysis(input.mesh.positions, input.mesh.indices, input.axis, input.offset),
    ),

  /** Select-by predicates over design data (feature/material/colour). */
  selectBy: protectedProcedure
    .input(
      z.object({
        document: designInput,
        predicate: z.discriminatedUnion('kind', [
          z.object({ kind: z.literal('feature-kind'), featureKind: z.string().max(60) }),
          z.object({ kind: z.literal('material'), materialId: z.string().max(100) }),
          z.object({ kind: z.literal('appearance'), appearanceId: z.string().max(100) }),
          z.object({ kind: z.literal('suppressed') }),
          z.object({ kind: z.literal('sketches') }),
          z.object({ kind: z.literal('components') }),
          z.object({ kind: z.literal('joints') }),
        ]),
      }),
    )
    .query(({ input }) => {
      const design = input.document as unknown as CadDesign;
      const predicate = input.predicate;
      let ids: string[] = [];
      switch (predicate.kind) {
        case 'feature-kind':
          ids = design.features
            .filter((feature) => feature.kind === predicate.featureKind)
            .map((feature) => feature.id);
          break;
        case 'material':
          ids = Object.entries(design.componentMaterialIds ?? {})
            .filter(([, id]) => id === predicate.materialId)
            .map(([instanceId]) => instanceId);
          if (design.bodyMaterialId === predicate.materialId) ids.push('__root__');
          break;
        case 'appearance':
          ids = Object.entries(design.faceAppearanceIds ?? {})
            .filter(([, id]) => id === predicate.appearanceId)
            .map(([face]) => `face:${face}`);
          if (design.bodyAppearanceId === predicate.appearanceId) ids.push('__root__');
          break;
        case 'suppressed':
          ids = design.features
            .filter((feature) => 'suppressed' in feature && feature.suppressed)
            .map((feature) => feature.id);
          break;
        case 'sketches':
          ids = design.features
            .filter((feature) => feature.kind === 'sketch')
            .map((feature) => feature.id);
          break;
        case 'components':
          ids = (design.components ?? []).map((component) => component.id);
          break;
        case 'joints':
          ids = (design.joints ?? []).map((joint) => joint.id);
          break;
      }
      return { ids };
    }),

  /** Slice 35 interaction depth: browser tree, selection, inspect, commands. */
  browserTree: protectedProcedure
    .input(z.object({ document: designInput }))
    .query(({ input }) => browserTree(input.document as unknown as CadDesign)),

  browserOp: protectedProcedure
    .input(
      z.object({
        document: designInput,
        op: z.discriminatedUnion('op', [
          z.object({
            op: z.literal('rename'),
            id: z.string().max(200),
            name: z.string().max(120),
          }),
          z.object({
            op: z.literal('reorder'),
            id: z.string().max(200),
            direction: z.enum(['earlier', 'later']),
          }),
          z.object({
            op: z.literal('suppress'),
            id: z.string().max(200),
            suppressed: z.boolean(),
          }),
          z.object({ op: z.literal('isolate'), id: z.string().max(200) }),
        ]),
      }),
    )
    .mutation(({ input }) => applyBrowserOp(input.document as unknown as CadDesign, input.op)),

  lassoPaint: protectedProcedure
    .input(
      z.object({
        entities: z.array(z.object({ id: z.string().max(200), x: num, y: num })).max(10000),
        polygon: z
          .array(z.object({ x: num, y: num }))
          .max(1000)
          .optional(),
        stroke: z
          .array(z.object({ x: num, y: num }))
          .max(1000)
          .optional(),
        radius: num.min(0).max(10000).optional(),
        current: z.array(z.string().max(200)).max(10000).optional(),
        mode: z.enum(['replace', 'add', 'remove']).optional(),
      }),
    )
    .query(({ input }) => ({
      ids: input.polygon
        ? lassoSelect(input.entities, input.polygon, input.current ?? [], input.mode ?? 'replace')
        : paintSelect(
            input.entities,
            input.stroke ?? [],
            input.radius ?? 0,
            input.current ?? [],
            input.mode ?? 'add',
          ),
    })),

  hover: protectedProcedure
    .input(
      z.object({
        entity: z.object({
          id: z.string().max(200),
          kind: z.enum(['body', 'face', 'edge', 'vertex', 'sketch', 'component', 'joint']),
          name: z.string().max(200).optional(),
          featureId: z.string().max(200).optional(),
          featureName: z.string().max(200).optional(),
        }),
      }),
    )
    .query(({ input }) => hoverTooltip(input.entity)),

  explode: protectedProcedure
    .input(
      z.object({
        components: z.array(z.object({ id: z.string().max(200), centre: vec3 })).max(1000),
        factor: num.min(-10).max(10),
        manual: z.record(z.string().max(200), vec3).optional(),
      }),
    )
    .query(({ input }) => ({
      offsets: explodedOffsets(input.components, input.factor, input.manual ?? {}),
    })),

  /** Manual exploded tweak (§8): axis/plane/free drag over the auto
   * offset with snap + max travel, trail lines back to assembled. */
  explodeTweakCatalogue: protectedProcedure.query(() => explodedTweakCatalogue()),
  explodeTweak: protectedProcedure
    .input(
      z.object({
        components: z
          .array(
            z.object({
              id: z.string().min(1).max(200),
              centre: vec3,
              grounded: z.boolean().optional(),
            }),
          )
          .max(1000),
        tweaks: z
          .array(
            z.object({
              componentId: z.string().min(1).max(200),
              delta: vec3,
              mode: z.enum(['axis', 'plane', 'free']).optional(),
              axis: z.union([z.enum(['x', 'y', 'z']), vec3]).optional(),
              snapMm: num.optional(),
              maxDistanceMm: num.optional(),
            }),
          )
          .max(1000),
        factor: num.min(-10).max(10).optional(),
        manual: z.record(z.string().max(200), vec3).optional(),
        trailStyle: z.enum(['straight', 'axis', 'none']).optional(),
        minTrailMm: num.min(0).max(10000).optional(),
      }),
    )
    .query(({ input }) =>
      resolveExplodedTweaks(input.components, input.tweaks, {
        factor: input.factor,
        manual: input.manual,
        trailStyle: input.trailStyle,
        minTrailMm: input.minTrailMm,
      }),
    ),

  inspectSurface: protectedProcedure
    .input(
      z.object({
        mesh: meshInput,
        viewDirection: vec3.optional(),
        pullDirection: vec3.optional(),
        minDraftDegrees: num.min(0).max(45).optional(),
        combPoints: z.array(vec3).max(1000).optional(),
      }),
    )
    .query(({ input }) => ({
      curvature: vertexCurvature(input.mesh.positions, input.mesh.indices),
      zebra: zebraBands(input.mesh.positions, input.mesh.indices, input.viewDirection ?? [0, 0, 1]),
      undercut: undercutAnalysis(
        input.mesh.positions,
        input.mesh.indices,
        input.pullDirection ?? [0, 0, 1],
        input.minDraftDegrees ?? 1,
      ),
      comb: input.combPoints ? curvatureComb(input.combPoints) : [],
    })),

  commands: protectedProcedure
    .input(
      z.object({
        document: designInput,
        query: z.string().max(200).optional(),
        context: z.string().max(60).optional(),
      }),
    )
    .query(({ input }) => {
      const design = input.document as unknown as CadDesign;
      return {
        markingMenu: markingMenu(design, input.context ?? 'body'),
        shortcutBar: shortcutBarCommands(design),
        results: searchCadCommands(input.query ?? ''),
      };
    }),

  closeDesign: protectedProcedure
    .input(
      z.object({
        dirty: z.boolean(),
        autosaveEnabled: z.boolean().optional(),
        choice: z.enum(['save', 'discard', 'cancel']).optional(),
      }),
    )
    .query(({ input }) => ({
      decision: closeDesignDecision({
        dirty: input.dirty,
        autosaveEnabled: input.autosaveEnabled ?? false,
      }),
      outcome: input.choice ? applyCloseChoice(input.choice, input.dirty) : null,
    })),
});
