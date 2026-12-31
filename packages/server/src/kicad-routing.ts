/**
 * KiCad routing procedures (slice 23): corner modes, collision highlight,
 * walk-around, shove, via types, width/layer switching, diff pairs,
 * length tuning, chain editing, drag/break/heal, unroute, cleanup,
 * fanout, arc tracks, teardrops, stitching/shielding. Slice 42 adds
 * predefined sizes, snap/optimize, mid-route vias, net highlight and
 * skew tuning. Spread into the
 * kicad router as `kicad.routing.*`, auto-projected as MCP tools.
 */

import { copperLayerNames } from '@dockflow/plugin-pcb/functions/board-setup';
import {
  arcTrack,
  breakTrack,
  cleanupBoard,
  cleanupReport,
  diffPairSkewReport,
  dragCornerDetailed,
  dragTrackSegmentDetailed,
  dragViaDetailed,
  editTracks,
  fanoutFootprint,
  healTracks,
  meanderPath,
  midRouteVia,
  netHighlightView,
  netLengthReadout,
  nextViaType,
  normalizeRoutingOptions,
  optimizeRoutePoints,
  placeVia,
  predefinedSizeChoices,
  routeDiffPair,
  routePath,
  routeWithLayerSwitch,
  routingCollisions,
  shoveTracks,
  snapRoutePoint,
  swapDiffPairPolarity,
  teardropPolygon,
  trackChain,
  tracksFromPath,
  tuneDiffPairSkew,
  tuneNetLength,
  unroute,
  viaShielding,
  viaSpan,
  viaStitching,
  walkAroundPath,
  widthChoices,
} from '@dockflow/plugin-pcb/functions/routing';
import { z } from 'zod';
import { boardInput, pointInput, toBoard } from './kicad-board-input';
import { setupInput, toSetup } from './kicad-setup';
import { protectedProcedure, t } from './procedure';

const finite = z.number().finite().min(-100000).max(100000);
const positive = z.number().positive().max(1000);
const layer = z.string().min(1).max(20);
const uuid = z.string().max(64);
const cornerMode = z.enum(['45', '90', 'free']);
const viaType = z.enum(['through', 'blind', 'buried', 'microvia']);
const points = z.array(pointInput).min(2).max(10000);
const viaSize = z.object({ diameter: positive, drill: positive });

export const kicadRoutingRouter = t.router({
  options: protectedProcedure
    .input(z.object({ options: z.unknown().optional() }))
    .query(({ input }) => normalizeRoutingOptions(input.options)),
  path: protectedProcedure
    .input(
      z.object({
        start: pointInput,
        end: pointInput,
        cornerMode: cornerMode.default('45'),
        horizontalFirst: z.boolean().default(true),
      }),
    )
    .query(({ input }) => ({
      points: routePath(input.start, input.end, input.cornerMode, input.horizontalFirst),
    })),
  collisions: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        points,
        width: positive,
        layer,
        netId: z.number().int(),
        clearanceMm: z.number().min(0).max(50).default(0.2),
      }),
    )
    .mutation(({ input }) => ({
      collisions: routingCollisions(
        toBoard(input.board),
        input.points,
        input.width,
        input.layer,
        input.netId,
        input.clearanceMm,
      ),
    })),
  walkAround: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        start: pointInput,
        end: pointInput,
        width: positive,
        layer,
        netId: z.number().int(),
        clearanceMm: z.number().min(0).max(50).default(0.2),
      }),
    )
    .mutation(({ input }) => ({
      points: walkAroundPath(
        toBoard(input.board),
        input.start,
        input.end,
        input.width,
        input.layer,
        input.netId,
        input.clearanceMm,
      ),
    })),
  shove: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        points,
        width: positive,
        layer,
        netId: z.number().int(),
        clearanceMm: z.number().min(0).max(50).default(0.2),
      }),
    )
    .mutation(({ input }) =>
      shoveTracks(
        toBoard(input.board),
        input.points,
        input.width,
        input.layer,
        input.netId,
        input.clearanceMm,
      ),
    ),
  viaTypes: protectedProcedure
    .input(z.object({ setup: setupInput, fromLayer: layer, toLayer: layer }))
    .mutation(({ input }) => {
      const copper = copperLayerNames(toSetup(input.setup).copperLayers);
      return {
        copperLayers: copper,
        spans: (['through', 'blind', 'buried', 'microvia'] as const).map((type) => ({
          type,
          next: nextViaType(type),
          ...viaSpan(type, input.fromLayer, input.toLayer, copper),
        })),
      };
    }),
  placeVia: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        at: pointInput,
        netId: z.number().int(),
        viaType: viaType.default('through'),
        fromLayer: layer,
        toLayer: layer,
        setup: setupInput,
        size: viaSize.optional(),
      }),
    )
    .mutation(({ input }) =>
      placeVia(
        toBoard(input.board),
        input.at,
        input.netId,
        input.viaType,
        input.fromLayer,
        input.toLayer,
        toSetup(input.setup),
        input.size,
      ),
    ),
  predefinedSizes: protectedProcedure
    .input(z.object({ setup: setupInput, net: z.string().max(200) }))
    .mutation(({ input }) => predefinedSizeChoices(toSetup(input.setup), input.net)),
  optimizePath: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        points,
        snapToPads: z.boolean().default(true),
        optimize: z.boolean().default(true),
        removeRedundant: z.boolean().default(true),
      }),
    )
    .mutation(({ input }) => {
      const board = toBoard(input.board);
      const snapped = input.points.map((point) => snapRoutePoint(board, point, input.snapToPads));
      return {
        points: optimizeRoutePoints(
          snapped.map((entry) => entry.point),
          { optimize: input.optimize, removeRedundant: input.removeRedundant },
        ),
        snappedTo: snapped.map((entry) => entry.snappedTo ?? null),
      };
    }),
  midRouteVia: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        at: pointInput,
        netId: z.number().int(),
        viaType: viaType.default('through'),
        fromLayer: layer,
        setup: setupInput,
        size: viaSize.optional(),
      }),
    )
    .mutation(({ input }) =>
      midRouteVia(
        toBoard(input.board),
        input.at,
        input.netId,
        input.viaType,
        input.fromLayer,
        toSetup(input.setup),
        input.size,
      ),
    ),
  netHighlight: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        highlightNet: z.number().int().nullable().default(null),
        colourOverrides: z.record(z.string(), z.string().max(16)).default({}),
        isolated: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => ({
      nets: netHighlightView(
        toBoard(input.board),
        input.highlightNet,
        Object.fromEntries(
          Object.entries(input.colourOverrides).map(([netId, colour]) => [Number(netId), colour]),
        ),
        input.isolated,
      ),
    })),
  tuneSkew: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        base: z.string().min(1).max(200),
        amplitudeMm: positive.default(1),
        spacingMm: positive.default(0.5),
        style: z.enum(['serpentine', 'sawtooth']).default('serpentine'),
      }),
    )
    .mutation(({ input }) =>
      tuneDiffPairSkew(toBoard(input.board), input.base, {
        amplitudeMm: input.amplitudeMm,
        spacingMm: input.spacingMm,
        style: input.style,
      }),
    ),
  widthChoices: protectedProcedure
    .input(z.object({ setup: setupInput, net: z.string().max(200), customMm: positive.optional() }))
    .mutation(({ input }) => ({
      choices: widthChoices(toSetup(input.setup), input.net, input.customMm),
    })),
  routeLayerSwitch: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        start: pointInput,
        viaAt: pointInput,
        end: pointInput,
        width: positive,
        fromLayer: layer,
        toLayer: layer,
        netId: z.number().int(),
        cornerMode: cornerMode.optional(),
        viaType: viaType.optional(),
        setup: setupInput,
      }),
    )
    .mutation(({ input }) => {
      const { board, setup, ...rest } = input;
      return routeWithLayerSwitch(toBoard(board), input.start, input.viaAt, input.end, {
        ...rest,
        setup: toSetup(setup),
      });
    }),
  diffPair: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        start: pointInput,
        end: pointInput,
        positiveNetId: z.number().int(),
        negativeNetId: z.number().int(),
        layer,
        setup: setupInput,
        cornerMode: cornerMode.optional(),
        viaAt: pointInput.optional(),
        toLayer: layer.optional(),
      }),
    )
    .mutation(({ input }) => {
      const { board, setup, start, end, ...rest } = input;
      return routeDiffPair(toBoard(board), start, end, { ...rest, setup: toSetup(setup) });
    }),
  swapPolarity: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        positiveNetId: z.number().int(),
        negativeNetId: z.number().int(),
      }),
    )
    .mutation(({ input }) => ({
      board: swapDiffPairPolarity(toBoard(input.board), input.positiveNetId, input.negativeNetId),
    })),
  netLength: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        netId: z.number().int(),
        dielectricConstant: z.number().positive().max(100).optional(),
      }),
    )
    .mutation(({ input }) =>
      netLengthReadout(toBoard(input.board), input.netId, input.dielectricConstant),
    ),
  skewReport: protectedProcedure
    .input(z.object({ board: boardInput }))
    .mutation(({ input }) => ({ pairs: diffPairSkewReport(toBoard(input.board)) })),
  meander: protectedProcedure
    .input(
      z.object({
        start: pointInput,
        end: pointInput,
        extraMm: z.number().min(0).max(100000),
        amplitudeMm: positive.default(1),
        spacingMm: positive.default(0.5),
        style: z.enum(['serpentine', 'sawtooth']).default('serpentine'),
      }),
    )
    .query(({ input }) =>
      meanderPath(input.start, input.end, input.extraMm, {
        amplitudeMm: input.amplitudeMm,
        spacingMm: input.spacingMm,
        style: input.style,
      }),
    ),
  tuneLength: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        trackUuid: uuid,
        targetLengthMm: positive,
        amplitudeMm: positive.default(1),
        spacingMm: positive.default(0.5),
        style: z.enum(['serpentine', 'sawtooth']).default('serpentine'),
      }),
    )
    .mutation(({ input }) =>
      tuneNetLength(toBoard(input.board), input.trackUuid, {
        targetLengthMm: input.targetLengthMm,
        amplitudeMm: input.amplitudeMm,
        spacingMm: input.spacingMm,
        style: input.style,
      }),
    ),
  chain: protectedProcedure
    .input(z.object({ board: boardInput, trackUuid: uuid }))
    .mutation(({ input }) => ({ tracks: trackChain(toBoard(input.board), input.trackUuid) })),
  editTracks: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        uuids: z.array(uuid).min(1).max(100000),
        widthMm: positive.optional(),
        layer: layer.optional(),
      }),
    )
    .mutation(({ input }) => ({
      board: editTracks(toBoard(input.board), input.uuids, {
        ...(input.widthMm ? { widthMm: input.widthMm } : {}),
        ...(input.layer ? { layer: input.layer } : {}),
      }),
    })),
  dragSegment: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        trackUuid: uuid,
        delta: pointInput,
        angleMode: cornerMode.optional(),
      }),
    )
    .mutation(({ input }) =>
      dragTrackSegmentDetailed(toBoard(input.board), input.trackUuid, input.delta, {
        angleMode: input.angleMode,
      }),
    ),
  dragCorner: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        at: pointInput,
        delta: pointInput,
        angleMode: cornerMode.optional(),
        netId: z.number().int().optional(),
        layer: layer.optional(),
      }),
    )
    .mutation(({ input }) =>
      dragCornerDetailed(toBoard(input.board), input.at, input.delta, {
        angleMode: input.angleMode,
        netId: input.netId,
        layer: input.layer,
      }),
    ),
  dragVia: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        viaUuid: uuid,
        to: pointInput,
        angleMode: cornerMode.optional(),
      }),
    )
    .mutation(({ input }) =>
      dragViaDetailed(toBoard(input.board), input.viaUuid, input.to, {
        angleMode: input.angleMode,
      }),
    ),
  breakTrack: protectedProcedure
    .input(z.object({ board: boardInput, trackUuid: uuid, at: pointInput }))
    .mutation(({ input }) => ({
      board: breakTrack(toBoard(input.board), input.trackUuid, input.at),
    })),
  heal: protectedProcedure
    .input(z.object({ board: boardInput }))
    .mutation(({ input }) => healTracks(toBoard(input.board))),
  unroute: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        scope: z.discriminatedUnion('kind', [
          z.object({ kind: z.literal('selected'), uuids: z.array(uuid).max(100000) }),
          z.object({ kind: z.literal('net'), netId: z.number().int() }),
          z.object({ kind: z.literal('net-class'), className: z.string().max(64) }),
          z.object({ kind: z.literal('global') }),
        ]),
        setup: setupInput,
      }),
    )
    .mutation(({ input }) => unroute(toBoard(input.board), input.scope, toSetup(input.setup))),
  cleanupReport: protectedProcedure
    .input(z.object({ board: boardInput }))
    .mutation(({ input }) => cleanupReport(toBoard(input.board))),
  cleanup: protectedProcedure
    .input(z.object({ board: boardInput }))
    .mutation(({ input }) => cleanupBoard(toBoard(input.board))),
  fanout: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        footprintUuid: uuid,
        stubMm: positive.optional(),
        toLayer: layer.optional(),
        widthMm: positive.optional(),
      }),
    )
    .mutation(({ input }) => {
      const { board, footprintUuid, ...options } = input;
      return fanoutFootprint(toBoard(board), footprintUuid, options);
    }),
  arc: protectedProcedure
    .input(
      z.object({
        center: pointInput,
        radiusMm: positive,
        startAngleDeg: finite,
        endAngleDeg: finite,
        width: positive,
        layer,
        netId: z.number().int(),
      }),
    )
    .query(({ input }) =>
      arcTrack(
        input.center,
        input.radiusMm,
        input.startAngleDeg,
        input.endAngleDeg,
        input.width,
        input.layer,
        input.netId,
      ),
    ),
  teardrop: protectedProcedure
    .input(
      z.object({
        center: pointInput,
        padRadiusMm: positive,
        trackDirection: pointInput,
        lengthMm: positive,
      }),
    )
    .query(({ input }) => ({
      polygon: teardropPolygon(
        input.center,
        input.padRadiusMm,
        input.trackDirection,
        input.lengthMm,
      ),
    })),
  stitching: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        polygon: z.array(pointInput).min(3).max(10000),
        netId: z.number().int(),
        spacingMm: positive,
        layers: z.tuple([layer, layer]).optional(),
      }),
    )
    .mutation(({ input }) =>
      viaStitching(toBoard(input.board), input.polygon, input.netId, input.spacingMm, input.layers),
    ),
  shielding: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        trackUuid: uuid,
        shieldNetId: z.number().int(),
        spacingMm: positive,
        offsetMm: positive,
      }),
    )
    .mutation(({ input }) =>
      viaShielding(
        toBoard(input.board),
        input.trackUuid,
        input.shieldNetId,
        input.spacingMm,
        input.offsetMm,
      ),
    ),
  route: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        start: pointInput,
        end: pointInput,
        width: positive,
        layer,
        netId: z.number().int(),
        cornerMode: cornerMode.default('45'),
        routerMode: z.enum(['highlight', 'shove', 'walk-around']).default('highlight'),
        clearanceMm: z.number().min(0).max(50).default(0.2),
        snapToPads: z.boolean().default(true),
        optimize: z.boolean().default(true),
        removeRedundant: z.boolean().default(true),
      }),
    )
    .mutation(({ input }) => {
      const board = toBoard(input.board);
      const start = snapRoutePoint(board, input.start, input.snapToPads).point;
      const end = snapRoutePoint(board, input.end, input.snapToPads).point;
      const rawPoints =
        input.routerMode === 'walk-around'
          ? walkAroundPath(
              board,
              start,
              end,
              input.width,
              input.layer,
              input.netId,
              input.clearanceMm,
            )
          : routePath(start, end, input.cornerMode, false);
      const points = optimizeRoutePoints(rawPoints, {
        optimize: input.optimize,
        removeRedundant: input.removeRedundant,
      });
      const shoved =
        input.routerMode === 'shove'
          ? shoveTracks(board, points, input.width, input.layer, input.netId, input.clearanceMm)
          : null;
      const base = shoved?.board ?? board;
      const tracks = tracksFromPath(points, input.width, input.layer, input.netId);
      return {
        board: { ...base, tracks: [...base.tracks, ...tracks] },
        points,
        tracks,
        collisions: routingCollisions(
          board,
          points,
          input.width,
          input.layer,
          input.netId,
          input.clearanceMm,
        ),
        moved: shoved?.moved ?? [],
        blocked: shoved?.blocked ?? [],
      };
    }),
});
