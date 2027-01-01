/// <reference path="./untyped-packages.d.ts" />
/**
 * KiCad zone procedures (slice 24): zone settings, manager ordering,
 * Clipper2-backed refill (all/selected), keepout violations, zone DRC,
 * copper shapes and net ties. Spread into the kicad router as
 * `kicad.zones.*`, auto-projected as MCP tools.
 */

import type { ZoneClipper } from '@dockflow/plugin-pcb/functions/zones';
import {
  copperShape,
  copyZoneSettings,
  createZone,
  fillZoneLayer,
  hatchLines,
  keepoutViolations,
  netTieNets,
  normalizeRefillPolicy,
  normalizeZoneSettings,
  refillZones,
  reorderZonePriorities,
  smoothPolygon,
  thermalSpokes,
  zoneDrc,
  zoneLayers,
  zoneManager,
} from '@dockflow/plugin-pcb/functions/zones';
import { z } from 'zod';
import { boardInput, pointInput, toBoard } from './kicad-board-input';
import { protectedProcedure, t } from './procedure';

let clipperPromise: Promise<ZoneClipper> | null = null;
function loadClipper(): Promise<ZoneClipper> {
  clipperPromise ??= import('clipper2-wasm/dist/es/clipper2z.js').then((m) =>
    (m.default as () => Promise<ZoneClipper>)(),
  );
  return clipperPromise;
}

const layer = z.string().min(1).max(20);
const uuid = z.string().max(64);
const polygon = z.array(pointInput).min(3).max(10000);

export const kicadZonesRouter = t.router({
  settings: protectedProcedure
    .input(z.object({ settings: z.unknown().optional() }))
    .query(({ input }) => normalizeZoneSettings(input.settings)),
  create: protectedProcedure
    .input(
      z.object({
        netId: z.number().int(),
        layers: z.array(layer).min(1).max(32),
        polygon,
        name: z.string().max(200).optional(),
        settings: z.unknown().optional(),
      }),
    )
    .mutation(({ input }) => ({ zone: createZone(input) })),
  copySettings: protectedProcedure
    .input(z.object({ board: boardInput, fromUuid: uuid, toUuid: uuid }))
    .mutation(({ input }) => {
      const board = toBoard(input.board);
      const from = board.zones.find((zone) => zone.uuid === input.fromUuid);
      if (!from) throw new Error('Source zone not found');
      return {
        board: {
          ...board,
          zones: board.zones.map((zone) =>
            zone.uuid === input.toUuid ? copyZoneSettings(from, zone) : zone,
          ),
        },
      };
    }),
  manager: protectedProcedure
    .input(z.object({ board: boardInput }))
    .query(({ input }) => ({ zones: zoneManager(toBoard(input.board)) })),
  reorder: protectedProcedure
    .input(z.object({ board: boardInput, orderedUuids: z.array(uuid).max(1000) }))
    .mutation(({ input }) => ({
      board: reorderZonePriorities(toBoard(input.board), input.orderedUuids),
    })),
  refill: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        uuids: z.array(uuid).max(1000).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const clipper = await loadClipper();
      return refillZones(clipper, toBoard(input.board), input.uuids);
    }),
  fillLayer: protectedProcedure
    .input(z.object({ board: boardInput, zoneUuid: uuid, layer }))
    .mutation(async ({ input }) => {
      const board = toBoard(input.board);
      const zone = board.zones.find((candidate) => candidate.uuid === input.zoneUuid);
      if (!zone) throw new Error('Zone not found');
      const clipper = await loadClipper();
      const { rings, report } = fillZoneLayer(clipper, board, zone, input.layer);
      const settings = normalizeZoneSettings(zone);
      return {
        rings,
        report,
        hatch:
          settings.fillMode === 'hatched'
            ? hatchLines(
                rings,
                settings.hatchThickness + settings.hatchGap,
                settings.hatchOrientation,
              )
            : [],
      };
    }),
  smooth: protectedProcedure
    .input(
      z.object({
        polygon,
        smoothing: z.enum(['none', 'chamfer', 'fillet']),
        radius: z.number().min(0).max(50),
      }),
    )
    .query(({ input }) => ({
      polygon: smoothPolygon(input.polygon, input.smoothing, input.radius),
    })),
  thermalSpokes: protectedProcedure
    .input(
      z.object({
        centre: pointInput,
        padRadius: z.number().min(0).max(100),
        gap: z.number().min(0).max(10).default(0.5),
        bridgeWidth: z.number().positive().max(10).default(0.5),
        count: z.number().int().min(0).max(16).default(4),
        angle: z.number().min(-180).max(180).default(45),
      }),
    )
    .query(({ input }) => ({
      spokes: thermalSpokes(
        input.centre,
        input.padRadius,
        input.gap,
        input.bridgeWidth,
        input.count,
        input.angle,
      ),
    })),
  keepoutViolations: protectedProcedure
    .input(z.object({ board: boardInput }))
    .query(({ input }) => ({ violations: keepoutViolations(toBoard(input.board)) })),
  drc: protectedProcedure.input(z.object({ board: boardInput })).mutation(async ({ input }) => {
    const clipper = await loadClipper();
    return { markers: zoneDrc(clipper, toBoard(input.board)) };
  }),
  copperShape: protectedProcedure
    .input(
      z.object({
        layer,
        polygon,
        netId: z.number().int().optional(),
      }),
    )
    .mutation(({ input }) => ({ graphic: copperShape(input) })),
  netTie: protectedProcedure
    .input(z.object({ board: boardInput, layer, polygon }))
    .query(({ input }) => ({
      nets: netTieNets(toBoard(input.board), input.polygon, input.layer),
      graphic: copperShape({ layer: input.layer, polygon: input.polygon }),
    })),
  refillPolicy: protectedProcedure
    .input(z.object({ policy: z.unknown().optional() }))
    .query(({ input }) => normalizeRefillPolicy(input.policy)),
  layers: protectedProcedure
    .input(z.object({ board: boardInput, zoneUuid: uuid }))
    .query(({ input }) => {
      const zone = toBoard(input.board).zones.find(
        (candidate) => candidate.uuid === input.zoneUuid,
      );
      if (!zone) throw new Error('Zone not found');
      return { layers: zoneLayers(zone) };
    }),
});
