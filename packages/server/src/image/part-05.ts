import {
  adjacentKeyframeTime,
  cinemagraphPlan,
  clampTimeline,
  DEFAULT_TIMELINE,
  type ImageTimeline,
  onionSkinPlan,
  optimizeFrames,
  removeClip,
  splitClip,
  timelineDurationMs,
  timelineDurationSec,
  trimClip,
  tweenFrames,
  validateDataSets,
} from '@dockflow/plugin-image/functions/image-timeline';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { windowLevelLayer } from '../image-analysis';
import { docAtFrame, extractVideoFrame, probeVideo, renderFramePng } from '../image-timeline';
import { protectedProcedure } from '../procedure';
import { b64, idInput, layerOf, load, mutate } from './shared';

export const imageProceduresPart05 = {
  windowLevel: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        mode: z.enum(['window', 'asinh', 'log', 'sqrt', 'histogram-equalize']).default('window'),
        center: z.number().min(-1000).max(1000).default(128),
        width: z.number().positive().max(4000).default(255),
        invert: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        async (doc) => {
          doc.layers.push({
            id: crypto.randomUUID(),
            name: `Window/level (${input.mode})`,
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            pngBase64: await windowLevelLayer(doc, input),
          });
          return doc;
        },
        'Window/level',
      ),
    ),
  // ---- Slice 10: frame/video timeline + variables ----
  timelineState: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    const timeline = clampTimeline(doc.timeline ?? structuredClone(DEFAULT_TIMELINE));
    return {
      timeline,
      durationMs: timelineDurationMs(timeline),
      durationSec: timelineDurationSec(timeline),
      cinemagraph: cinemagraphPlan(timeline),
      variables: doc.variables ?? [],
      dataSets: doc.dataSets ?? [],
      dataSetIssues: validateDataSets(doc.variables ?? [], doc.dataSets ?? []),
    };
  }),
  setTimeline: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        kind: z.enum(['frames', 'video']).optional(),
        fps: z.number().min(1).max(120).optional(),
        loopCount: z.number().int().min(0).max(65535).optional(),
        workArea: z
          .object({ startFrame: z.number().int().min(0), endFrame: z.number().int().min(0) })
          .nullable()
          .optional(),
        onionSkin: z
          .object({
            enabled: z.boolean(),
            before: z.number().int().min(0).max(10),
            after: z.number().int().min(0).max(10),
            opacity: z.number().min(0.05).max(1),
          })
          .optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const timeline: ImageTimeline = {
            ...(doc.timeline ?? structuredClone(DEFAULT_TIMELINE)),
            ...(input.kind ? { kind: input.kind } : {}),
            ...(input.fps ? { fps: input.fps } : {}),
            ...(input.loopCount !== undefined ? { loopCount: input.loopCount } : {}),
            ...(input.workArea !== undefined ? { workArea: input.workArea } : {}),
            ...(input.onionSkin ? { onionSkin: input.onionSkin } : {}),
          };
          doc.timeline = clampTimeline(timeline);
          return doc;
        },
        'Timeline settings',
      ),
    ),
  createFrameAnimation: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        fromLayers: z.boolean().default(false),
        delayMs: z.number().min(0).max(60000).default(100),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const stateOf = (onlyId?: string) =>
            Object.fromEntries(
              doc.layers.map((l) => [
                l.id,
                { visible: onlyId ? l.id === onlyId : l.visible, opacity: l.opacity },
              ]),
            );
          const frames = input.fromLayers
            ? doc.layers.map((l, i) => ({
                id: crypto.randomUUID(),
                name: `Frame ${i + 1} (${l.name})`,
                delayMs: input.delayMs,
                layerState: stateOf(l.id),
              }))
            : [
                {
                  id: crypto.randomUUID(),
                  name: 'Frame 1',
                  delayMs: input.delayMs,
                  layerState: stateOf(),
                },
              ];
          doc.timeline = clampTimeline({
            ...(doc.timeline ?? structuredClone(DEFAULT_TIMELINE)),
            kind: 'frames',
            frames,
          });
          return doc;
        },
        input.fromLayers ? 'Make frames from layers' : 'Create frame animation',
      ),
    ),
  addFrame: protectedProcedure
    .input(z.object({ id: z.string(), duplicateIndex: z.number().int().min(0).optional() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const timeline = doc.timeline ?? structuredClone(DEFAULT_TIMELINE);
          const source =
            input.duplicateIndex !== undefined
              ? timeline.frames[input.duplicateIndex]
              : timeline.frames[timeline.frames.length - 1];
          const frame = source
            ? { ...structuredClone(source), id: crypto.randomUUID(), name: `${source.name} copy` }
            : {
                id: crypto.randomUUID(),
                name: 'Frame 1',
                delayMs: 100,
                layerState: Object.fromEntries(
                  doc.layers.map((l) => [l.id, { visible: l.visible, opacity: l.opacity }]),
                ),
              };
          timeline.frames.push(frame);
          doc.timeline = clampTimeline(timeline);
          return doc;
        },
        'Add frame',
      ),
    ),
  deleteFrame: protectedProcedure
    .input(z.object({ id: z.string(), index: z.number().int().min(0) }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          if (doc.timeline) doc.timeline.frames.splice(input.index, 1);
          return doc;
        },
        'Delete frame',
      ),
    ),
  setFrameDelay: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        index: z.number().int().min(0).optional(),
        delayMs: z.number().min(0).max(60000),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          for (const [i, frame] of (doc.timeline?.frames ?? []).entries())
            if (input.index === undefined || input.index === i) frame.delayMs = input.delayMs;
          return doc;
        },
        'Frame delay',
      ),
    ),
  reorderFrame: protectedProcedure
    .input(z.object({ id: z.string(), from: z.number().int().min(0), to: z.number().int().min(0) }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const frames = doc.timeline?.frames ?? [];
          const [moved] = frames.splice(input.from, 1);
          if (moved) frames.splice(Math.min(input.to, frames.length), 0, moved);
          return doc;
        },
        'Reorder frame',
      ),
    ),
  reverseFrames: protectedProcedure.input(idInput).mutation(({ ctx, input }) =>
    mutate(
      ctx.session.user.id,
      input.id,
      (doc) => {
        doc.timeline?.frames.reverse();
        return doc;
      },
      'Reverse frames',
    ),
  ),
  tweenFrames: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        fromIndex: z.number().int().min(0),
        steps: z.number().int().min(1).max(200),
        position: z.boolean().default(true),
        opacity: z.boolean().default(true),
        effects: z.boolean().default(true),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const frames = doc.timeline?.frames ?? [];
          const a = frames[input.fromIndex];
          const b = frames[input.fromIndex + 1];
          if (!a || !b)
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Tween needs two adjacent frames',
            });
          frames.splice(
            input.fromIndex + 1,
            0,
            ...tweenFrames(a, b, input.steps, input, () => crypto.randomUUID()),
          );
          if (doc.timeline) doc.timeline = clampTimeline(doc.timeline);
          return doc;
        },
        'Tween animation',
      ),
    ),
  optimizeAnimation: protectedProcedure.input(idInput).mutation(({ ctx, input }) =>
    mutate(
      ctx.session.user.id,
      input.id,
      (doc) => {
        if (doc.timeline) doc.timeline.frames = optimizeFrames(doc.timeline.frames);
        return doc;
      },
      'Optimise animation',
    ),
  ),
  flattenFramesIntoLayers: protectedProcedure.input(idInput).mutation(({ ctx, input }) =>
    mutate(
      ctx.session.user.id,
      input.id,
      async (doc) => {
        const frames = doc.timeline?.frames ?? [];
        for (const frame of frames)
          doc.layers.push({
            id: crypto.randomUUID(),
            name: frame.name,
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            pngBase64: (await renderFramePng(doc, frame)).toString('base64'),
          });
        return doc;
      },
      'Flatten frames into layers',
    ),
  ),
  framePreview: protectedProcedure
    .input(z.object({ id: z.string(), index: z.number().int().min(0) }))
    .query(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const timeline = clampTimeline(doc.timeline ?? structuredClone(DEFAULT_TIMELINE));
      const frame = timeline.frames[input.index];
      if (!frame) throw new TRPCError({ code: 'NOT_FOUND', message: 'Frame not found' });
      const onion = [];
      for (const skin of onionSkinPlan(timeline, input.index)) {
        const skinFrame = timeline.frames[skin.index]!;
        onion.push({
          index: skin.index,
          opacity: skin.opacity,
          pngBase64: (await renderFramePng(doc, skinFrame)).toString('base64'),
        });
      }
      return { pngBase64: (await renderFramePng(doc, frame)).toString('base64'), onion };
    }),
  applyFrame: protectedProcedure
    .input(z.object({ id: z.string(), index: z.number().int().min(0) }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        async (doc) => {
          const frame = doc.timeline?.frames[input.index];
          if (!frame) throw new TRPCError({ code: 'NOT_FOUND', message: 'Frame not found' });
          const at = await docAtFrame(doc, frame);
          doc.layers = at.layers;
          return doc;
        },
        'Apply frame state',
      ),
    ),
  addVideoClip: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerId: z.string(),
        name: z.string().max(200).optional(),
        startSec: z.number().min(0).default(0),
        durationSec: z.number().positive().max(86400).default(5),
        sourceFps: z.number().min(1).max(240).default(24),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const layer = layerOf(doc, input.layerId);
          const timeline = doc.timeline ?? structuredClone(DEFAULT_TIMELINE);
          timeline.kind = 'video';
          timeline.clips.push({
            id: crypto.randomUUID(),
            layerId: layer.id,
            name: input.name ?? layer.name,
            startSec: input.startSec,
            durationSec: input.durationSec,
            inSec: 0,
            outSec: input.durationSec,
            sourceFps: input.sourceFps,
            interpretFps: input.sourceFps,
            alphaMode: 'straight',
            keyframes: [],
          });
          doc.timeline = clampTimeline(timeline);
          return doc;
        },
        'Add video clip',
      ),
    ),
  importVideo: protectedProcedure
    .input(z.object({ id: z.string(), name: z.string().max(200), dataBase64: b64 }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        async (doc) => {
          const probe = await probeVideo(input.dataBase64);
          const poster = await extractVideoFrame(input.dataBase64, 0, doc.width, doc.height);
          const layer = {
            id: crypto.randomUUID(),
            name: input.name,
            visible: true,
            opacity: 1,
            blendMode: 'normal' as const,
            pngBase64: poster,
          };
          doc.layers.push(layer);
          const timeline = doc.timeline ?? structuredClone(DEFAULT_TIMELINE);
          timeline.kind = 'video';
          timeline.clips.push({
            id: crypto.randomUUID(),
            layerId: layer.id,
            name: input.name,
            startSec: 0,
            durationSec: probe.durationSec || 5,
            inSec: 0,
            outSec: probe.durationSec || 5,
            sourceFps: probe.fps || 24,
            interpretFps: probe.fps || 24,
            alphaMode: 'straight',
            keyframes: [],
          });
          doc.timeline = clampTimeline(timeline);
          return doc;
        },
        'Import video',
      ),
    ),
  replaceFootage: protectedProcedure
    .input(z.object({ id: z.string(), clipId: z.string(), dataBase64: b64 }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        async (doc) => {
          const clip = doc.timeline?.clips.find((c) => c.id === input.clipId);
          if (!clip) throw new TRPCError({ code: 'NOT_FOUND', message: 'Clip not found' });
          const probe = await probeVideo(input.dataBase64);
          const layer = layerOf(doc, clip.layerId);
          layer.pngBase64 = await extractVideoFrame(
            input.dataBase64,
            clip.inSec,
            doc.width,
            doc.height,
          );
          clip.outSec = Math.max(clip.inSec + clip.durationSec, probe.durationSec);
          clip.sourceFps = probe.fps || clip.sourceFps;
          return doc;
        },
        'Replace footage',
      ),
    ),
  interpretFootage: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        clipId: z.string(),
        interpretFps: z.number().min(1).max(240).optional(),
        alphaMode: z.enum(['straight', 'premultiplied', 'ignore']).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const clip = doc.timeline?.clips.find((c) => c.id === input.clipId);
          if (!clip) throw new TRPCError({ code: 'NOT_FOUND', message: 'Clip not found' });
          if (input.interpretFps) clip.interpretFps = input.interpretFps;
          if (input.alphaMode) clip.alphaMode = input.alphaMode;
          return doc;
        },
        'Interpret footage',
      ),
    ),
  trimClip: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        clipId: z.string(),
        edge: z.enum(['head', 'tail']),
        deltaSec: z.number().min(-86400).max(86400),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const timeline = doc.timeline;
          const index = timeline?.clips.findIndex((c) => c.id === input.clipId) ?? -1;
          if (!timeline || index < 0)
            throw new TRPCError({ code: 'NOT_FOUND', message: 'Clip not found' });
          timeline.clips[index] = trimClip(timeline.clips[index]!, input.edge, input.deltaSec);
          doc.timeline = clampTimeline(timeline);
          return doc;
        },
        'Trim clip',
      ),
    ),
  splitClipAt: protectedProcedure
    .input(z.object({ id: z.string(), clipId: z.string(), atSec: z.number().min(0) }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const timeline = doc.timeline;
          const index = timeline?.clips.findIndex((c) => c.id === input.clipId) ?? -1;
          if (!timeline || index < 0)
            throw new TRPCError({ code: 'NOT_FOUND', message: 'Clip not found' });
          const parts = splitClip(timeline.clips[index]!, input.atSec, () => crypto.randomUUID());
          if (!parts)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Playhead is outside the clip' });
          timeline.clips.splice(index, 1, ...parts);
          doc.timeline = clampTimeline(timeline);
          return doc;
        },
        'Split clip',
      ),
    ),
  removeClip: protectedProcedure
    .input(z.object({ id: z.string(), clipId: z.string(), mode: z.enum(['lift', 'extract']) }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          if (doc.timeline)
            doc.timeline.clips = removeClip(doc.timeline.clips, input.clipId, input.mode);
          return doc;
        },
        input.mode === 'lift' ? 'Lift clip' : 'Extract clip',
      ),
    ),
  setKeyframe: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        clipId: z.string(),
        property: z.enum([
          'opacity',
          'positionX',
          'positionY',
          'styleOpacity',
          'maskX',
          'maskY',
          'filterAmount',
        ]),
        timeSec: z.number().min(0),
        value: z.number().finite(),
        interpolation: z.enum(['hold', 'linear']).default('linear'),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const clip = doc.timeline?.clips.find((c) => c.id === input.clipId);
          if (!clip) throw new TRPCError({ code: 'NOT_FOUND', message: 'Clip not found' });
          clip.keyframes = clip.keyframes.filter(
            (k) => !(k.property === input.property && Math.abs(k.timeSec - input.timeSec) < 1e-6),
          );
          clip.keyframes.push({
            id: crypto.randomUUID(),
            property: input.property,
            timeSec: input.timeSec,
            value: input.value,
            interpolation: input.interpolation,
          });
          if (doc.timeline) doc.timeline = clampTimeline(doc.timeline);
          return doc;
        },
        'Set keyframe',
      ),
    ),
  deleteKeyframe: protectedProcedure
    .input(z.object({ id: z.string(), clipId: z.string(), keyframeId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const clip = doc.timeline?.clips.find((c) => c.id === input.clipId);
          if (clip) clip.keyframes = clip.keyframes.filter((k) => k.id !== input.keyframeId);
          return doc;
        },
        'Delete keyframe',
      ),
    ),
  keyframeNav: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        clipId: z.string(),
        timeSec: z.number().min(0),
        direction: z.union([z.literal(1), z.literal(-1)]),
      }),
    )
    .query(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const clip = doc.timeline?.clips.find((c) => c.id === input.clipId);
      if (!clip) throw new TRPCError({ code: 'NOT_FOUND', message: 'Clip not found' });
      return { timeSec: adjacentKeyframeTime(clip, input.timeSec, input.direction) };
    }),
};
