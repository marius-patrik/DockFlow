import {
  angleDegrees,
  countGroupSummary,
  distancePx,
  measurementLogCsv,
  polygonAreaPx,
  polygonPerimeterPx,
  toLogical,
} from '@dockflow/plugin-image/functions/image-analysis';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { historyBrushStroke, measureSelection, samplerReadouts } from '../image-analysis';
import { exportPng } from '../image-core';
import { protectedProcedure } from '../procedure';
import { idInput, layerOf, load, mutate, rgbInput, store } from './shared';

export const imageProceduresPart04 = {
  createSnapshot: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(200),
        kind: z.enum(['full', 'merged', 'layer']).default('full'),
        layerId: z.string().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        async (doc) => {
          const layers =
            input.kind === 'merged'
              ? [
                  {
                    id: crypto.randomUUID(),
                    name: 'Merged',
                    visible: true,
                    opacity: 1,
                    blendMode: 'normal' as const,
                    pngBase64: (await exportPng(doc)).toString('base64'),
                  },
                ]
              : input.kind === 'layer'
                ? [structuredClone(layerOf(doc, input.layerId ?? ''))]
                : structuredClone(doc.layers);
          doc.snapshots = [
            ...(doc.snapshots ?? []),
            {
              id: crypto.randomUUID(),
              name: input.name,
              kind: input.kind,
              createdAt: new Date().toISOString(),
              width: doc.width,
              height: doc.height,
              layers,
              selection: doc.selection ?? null,
            },
          ].slice(-50);
          return doc;
        },
        `Snapshot ${input.name}`,
      ),
    ),
  renameSnapshot: protectedProcedure
    .input(z.object({ id: z.string(), snapshotId: z.string(), name: z.string().min(1).max(200) }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const snapshot = (doc.snapshots ?? []).find((s) => s.id === input.snapshotId);
          if (!snapshot) throw new TRPCError({ code: 'NOT_FOUND', message: 'Snapshot not found' });
          snapshot.name = input.name;
          return doc;
        },
        'Rename snapshot',
      ),
    ),
  deleteSnapshot: protectedProcedure
    .input(z.object({ id: z.string(), snapshotId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          doc.snapshots = (doc.snapshots ?? []).filter((s) => s.id !== input.snapshotId);
          return doc;
        },
        'Delete snapshot',
      ),
    ),
  restoreSnapshot: protectedProcedure
    .input(z.object({ id: z.string(), snapshotId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const snapshot = (doc.snapshots ?? []).find((s) => s.id === input.snapshotId);
          if (!snapshot) throw new TRPCError({ code: 'NOT_FOUND', message: 'Snapshot not found' });
          doc.width = snapshot.width;
          doc.height = snapshot.height;
          doc.layers = structuredClone(snapshot.layers);
          doc.selection = snapshot.selection ?? null;
          return doc;
        },
        'Restore snapshot',
      ),
    ),
  /** New document from a snapshot (Photoshop duplicate state/snapshot). */
  documentFromSnapshot: protectedProcedure
    .input(
      z.object({ id: z.string(), snapshotId: z.string(), name: z.string().max(200).optional() }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const snapshot = (doc.snapshots ?? []).find((s) => s.id === input.snapshotId);
      if (!snapshot) throw new TRPCError({ code: 'NOT_FOUND', message: 'Snapshot not found' });
      return store(ctx.session.user.id, {
        ...structuredClone(doc),
        id: crypto.randomUUID(),
        name: input.name ?? `${doc.name} (${snapshot.name})`,
        width: snapshot.width,
        height: snapshot.height,
        layers: structuredClone(snapshot.layers),
        selection: snapshot.selection ?? null,
        snapshots: [],
        editLog: [
          { at: new Date().toISOString(), action: `Created from snapshot ${snapshot.name}` },
        ],
      });
    }),
  /** History / art-history brush painting from a snapshot source. */
  historyBrush: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerId: z.string(),
        snapshotId: z.string().optional(),
        points: z
          .array(z.object({ x: z.number(), y: z.number() }))
          .min(1)
          .max(5000),
        size: z.number().min(1).max(2000).default(40),
        hardness: z.number().min(0).max(1).default(0.5),
        opacity: z.number().min(0).max(1).default(1),
        mode: z.enum(['history', 'art-history']).default('history'),
        seed: z.number().int().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        async (doc) => {
          const snapshot = input.snapshotId
            ? (doc.snapshots ?? []).find((s) => s.id === input.snapshotId)
            : (doc.snapshots ?? [])[0];
          if (!snapshot)
            throw new TRPCError({
              code: 'NOT_FOUND',
              message: 'No snapshot to paint from; create a snapshot first',
            });
          const sourcePng =
            snapshot.kind === 'full'
              ? (
                  await exportPng({
                    ...doc,
                    width: snapshot.width,
                    height: snapshot.height,
                    layers: snapshot.layers,
                  })
                ).toString('base64')
              : snapshot.layers[0]!.pngBase64;
          const layer = layerOf(doc, input.layerId);
          const painted = await historyBrushStroke(doc, layer, sourcePng, input);
          doc.layers = doc.layers.map((l) => (l.id === layer.id ? painted : l));
          return doc;
        },
        input.mode === 'art-history' ? 'Art history brush' : 'History brush',
      ),
    ),
  setMeasurementScale: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        scale: z
          .object({
            pixels: z.number().positive().max(1_000_000),
            logicalLength: z.number().positive().max(1_000_000),
            unit: z.string().min(1).max(20),
          })
          .nullable(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          doc.measurementScale = input.scale;
          return doc;
        },
        'Set measurement scale',
      ),
    ),
  addColorSampler: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        x: z.number().int().min(0).max(100_000),
        y: z.number().int().min(0).max(100_000),
        size: z.number().int().min(1).max(101).default(3),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const samplers = doc.colorSamplers ?? [];
          if (samplers.length >= 10)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Maximum 10 colour samplers' });
          doc.colorSamplers = [
            ...samplers,
            { id: crypto.randomUUID(), x: input.x, y: input.y, size: input.size },
          ];
          return doc;
        },
        'Add colour sampler',
      ),
    ),
  deleteColorSampler: protectedProcedure
    .input(z.object({ id: z.string(), samplerId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          doc.colorSamplers = (doc.colorSamplers ?? []).filter((s) => s.id !== input.samplerId);
          return doc;
        },
        'Delete colour sampler',
      ),
    ),
  clearColorSamplers: protectedProcedure.input(idInput).mutation(({ ctx, input }) =>
    mutate(
      ctx.session.user.id,
      input.id,
      (doc) => {
        doc.colorSamplers = [];
        return doc;
      },
      'Clear colour samplers',
    ),
  ),
  samplerReadouts: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => samplerReadouts(await load(ctx.session.user.id, input.id))),
  createCountGroup: protectedProcedure
    .input(z.object({ id: z.string(), name: z.string().min(1).max(200), color: rgbInput }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          doc.countGroups = [
            ...(doc.countGroups ?? []),
            { id: crypto.randomUUID(), name: input.name, color: input.color, marks: [] },
          ].slice(-50);
          return doc;
        },
        'Create count group',
      ),
    ),
  updateCountGroup: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        groupId: z.string(),
        name: z.string().min(1).max(200).optional(),
        color: rgbInput.optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const group = (doc.countGroups ?? []).find((g) => g.id === input.groupId);
          if (!group) throw new TRPCError({ code: 'NOT_FOUND', message: 'Count group not found' });
          if (input.name) group.name = input.name;
          if (input.color) group.color = input.color;
          return doc;
        },
        'Update count group',
      ),
    ),
  addCountMark: protectedProcedure
    .input(z.object({ id: z.string(), groupId: z.string(), x: z.number(), y: z.number() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const group = (doc.countGroups ?? []).find((g) => g.id === input.groupId);
          if (!group) throw new TRPCError({ code: 'NOT_FOUND', message: 'Count group not found' });
          group.marks = [...group.marks, { x: input.x, y: input.y }].slice(-10_000);
          return doc;
        },
        'Count mark',
      ),
    ),
  deleteCountMark: protectedProcedure
    .input(z.object({ id: z.string(), groupId: z.string(), index: z.number().int().min(0) }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const group = (doc.countGroups ?? []).find((g) => g.id === input.groupId);
          if (!group) throw new TRPCError({ code: 'NOT_FOUND', message: 'Count group not found' });
          group.marks = group.marks.filter((_, i) => i !== input.index);
          return doc;
        },
        'Delete count mark',
      ),
    ),
  clearCountGroup: protectedProcedure
    .input(z.object({ id: z.string(), groupId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const group = (doc.countGroups ?? []).find((g) => g.id === input.groupId);
          if (group) group.marks = [];
          return doc;
        },
        'Clear count group',
      ),
    ),
  deleteCountGroup: protectedProcedure
    .input(z.object({ id: z.string(), groupId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          doc.countGroups = (doc.countGroups ?? []).filter((g) => g.id !== input.groupId);
          return doc;
        },
        'Delete count group',
      ),
    ),
  countSummary: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return countGroupSummary(doc.countGroups ?? []);
  }),
  recordMeasurement: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        kind: z.enum(['distance', 'angle', 'area', 'count', 'selection', 'ruler']),
        label: z.string().min(1).max(200),
        pixels: z.number().finite(),
        detail: z.string().max(500).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const { logical, unit } = toLogical(
            input.pixels,
            input.kind,
            doc.measurementScale ?? null,
            doc.resolution ?? 72,
          );
          doc.measurements = [
            ...(doc.measurements ?? []),
            {
              id: crypto.randomUUID(),
              kind: input.kind,
              label: input.label,
              pixels: input.pixels,
              logical,
              unit,
              recordedAt: new Date().toISOString(),
              ...(input.detail ? { detail: input.detail } : {}),
            },
          ].slice(-1000);
          return doc;
        },
        'Record measurement',
      ),
    ),
  measureDistance: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        a: z.object({ x: z.number(), y: z.number() }),
        b: z.object({ x: z.number(), y: z.number() }),
        label: z.string().max(200).default('Distance'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const pixels = distancePx(input.a, input.b);
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        (d) => {
          const { logical, unit } = toLogical(
            pixels,
            'distance',
            d.measurementScale ?? null,
            d.resolution ?? 72,
          );
          d.measurements = [
            ...(d.measurements ?? []),
            {
              id: crypto.randomUUID(),
              kind: 'distance' as const,
              label: input.label,
              pixels,
              logical,
              unit,
              recordedAt: new Date().toISOString(),
              detail: `(${input.a.x},${input.a.y}) to (${input.b.x},${input.b.y})`,
            },
          ].slice(-1000);
          return d;
        },
        'Measure distance',
      );
      return { doc, pixels, measurement: doc.measurements![doc.measurements!.length - 1] };
    }),
  measureAngle: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        vertex: z.object({ x: z.number(), y: z.number() }),
        a: z.object({ x: z.number(), y: z.number() }),
        b: z.object({ x: z.number(), y: z.number() }),
        label: z.string().max(200).default('Angle'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const degrees = angleDegrees(input.vertex, input.a, input.b);
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        (d) => {
          d.measurements = [
            ...(d.measurements ?? []),
            {
              id: crypto.randomUUID(),
              kind: 'angle' as const,
              label: input.label,
              pixels: degrees,
              logical: degrees,
              unit: 'deg',
              recordedAt: new Date().toISOString(),
            },
          ].slice(-1000);
          return d;
        },
        'Measure angle',
      );
      return { doc, degrees, measurement: doc.measurements![doc.measurements!.length - 1] };
    }),
  measurePolygon: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        points: z
          .array(z.object({ x: z.number(), y: z.number() }))
          .min(3)
          .max(1000),
        label: z.string().max(200).default('Polygon'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const areaPx = polygonAreaPx(input.points);
      const perimeterPx = polygonPerimeterPx(input.points);
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        (d) => {
          const at = new Date().toISOString();
          const area = toLogical(areaPx, 'area', d.measurementScale ?? null, d.resolution ?? 72);
          const perimeter = toLogical(
            perimeterPx,
            'distance',
            d.measurementScale ?? null,
            d.resolution ?? 72,
          );
          d.measurements = [
            ...(d.measurements ?? []),
            {
              id: crypto.randomUUID(),
              kind: 'area' as const,
              label: `${input.label} area`,
              pixels: areaPx,
              logical: area.logical,
              unit: area.unit,
              recordedAt: at,
            },
            {
              id: crypto.randomUUID(),
              kind: 'distance' as const,
              label: `${input.label} perimeter`,
              pixels: perimeterPx,
              logical: perimeter.logical,
              unit: perimeter.unit,
              recordedAt: at,
            },
          ].slice(-1000);
          return d;
        },
        'Measure polygon',
      );
      return { doc, areaPx, perimeterPx };
    }),
  measureSelection: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => measureSelection(await load(ctx.session.user.id, input.id))),
  recordSelectionMeasurement: protectedProcedure
    .input(z.object({ id: z.string(), label: z.string().max(200).default('Selection') }))
    .mutation(async ({ ctx, input }) => {
      const before = await load(ctx.session.user.id, input.id);
      const measured = await measureSelection(before);
      if (!measured)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'No active selection to measure' });
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        (d) => {
          d.measurements = [
            ...(d.measurements ?? []),
            {
              id: crypto.randomUUID(),
              kind: 'selection' as const,
              label: input.label,
              pixels: measured.areaPx,
              logical: measured.area.logical,
              unit: measured.area.unit,
              recordedAt: new Date().toISOString(),
              detail: `perimeter ${measured.perimeterPx}px, centroid (${measured.centroid.x.toFixed(1)},${measured.centroid.y.toFixed(1)})`,
            },
          ].slice(-1000);
          return d;
        },
        'Record selection measurement',
      );
      return { doc, measured };
    }),
  measurementLog: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    const entries = doc.measurements ?? [];
    return { entries, csv: measurementLogCsv(entries) };
  }),
  deleteMeasurement: protectedProcedure
    .input(z.object({ id: z.string(), measurementId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          doc.measurements = (doc.measurements ?? []).filter((m) => m.id !== input.measurementId);
          return doc;
        },
        'Delete measurement',
      ),
    ),
  clearMeasurements: protectedProcedure.input(idInput).mutation(({ ctx, input }) =>
    mutate(
      ctx.session.user.id,
      input.id,
      (doc) => {
        doc.measurements = [];
        return doc;
      },
      'Clear measurements',
    ),
  ),
  /** DICOM window/level + FITS stretch display transform as a new layer. */
};
