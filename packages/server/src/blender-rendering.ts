import {
  applyRenderOperator,
  COMPOSITOR_CATALOGUE,
  evaluateCompositor,
  normalizeRender,
  RENDER_CATALOGUE,
  renderPlan,
} from '@dockflow/plugin-3d/functions/rendering';
import type { BlenderSceneDocument } from '@dockflow/plugin-3d/functions/scene-types';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { loadScene } from './load-scene';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Rendering & Compositor procedures (slice 33), spread into the
 * blender router so they auto-project as MCP tools. */

const sceneRef = z.object({ sceneId: z.number().int() });
const num = z.number().finite();
const id = z.string().max(100);

export const renderInput = z.object({
  engine: z.string().max(1000),
  eevee: z.object({
    shadowCubeSize: num,
    shadowCascadeSize: num,
    softShadows: z.boolean(),
    lightBleedBias: num,
    ambientOcclusion: z.boolean(),
    bloom: z.boolean(),
    depthOfField: z.boolean(),
    motionBlur: z.boolean(),
    screenSpaceRefraction: z.boolean(),
    screenSpaceReflection: z.boolean(),
    volumetrics: z.boolean(),
    hair: z.boolean(),
    overscanPercent: num,
  }),
  cycles: z.object({
    device: z.string().max(1000),
    samples: num,
    adaptiveSampling: z.boolean(),
    noiseThreshold: num,
    minSamples: num,
    timeLimitSeconds: num,
    seed: num,
    animatedSeed: z.boolean(),
    maxBounces: num,
    diffuseBounces: num,
    glossyBounces: num,
    transmissionBounces: num,
    volumeBounces: num,
    transparentBounces: num,
    clampDirect: num,
    clampIndirect: num,
    causticsReflective: z.boolean(),
    causticsRefractive: z.boolean(),
    filterGlossy: num,
    multipleImportanceSampling: z.boolean(),
    lightPortals: z.boolean(),
    pathGuiding: z.boolean(),
    denoiseViewport: z.boolean(),
    denoiseRender: z.boolean(),
    denoisePrefilter: z.string().max(1000),
    denoisePasses: z.string().max(1000),
  }),
  workbench: z.object({
    lighting: z.string().max(1000),
    matcap: z.string().max(1000),
    colourMode: z.string().max(1000),
    cavity: z.boolean(),
    shadow: z.boolean(),
    antiAliasing: z.string().max(1000),
    outline: z.boolean(),
  }),
  output: z.object({
    width: num,
    height: num,
    percentage: num,
    aspectX: num,
    aspectY: num,
    border: z.object({ enabled: z.boolean(), minX: num, minY: num, maxX: num, maxY: num }),
    cropToBorder: z.boolean(),
    frameStart: num,
    frameEnd: num,
    frameStep: num,
    frameMapOld: num,
    frameMapNew: num,
    pathPattern: z.string().max(1000),
    format: z.string().max(1000),
    colourDepth: num,
    compression: num,
    ffmpegContainer: z.string().max(1000),
    ffmpegCodec: z.string().max(1000),
    rateControl: z.string().max(1000),
    audioCodec: z.string().max(1000),
    metadata: z.boolean(),
  }),
  colourManagement: z.object({
    displayDevice: z.string().max(1000),
    viewTransform: z.string().max(1000),
    look: z.string().max(1000),
    exposure: num,
    gamma: num,
    sequencerColourSpace: z.string().max(1000),
    ocioConfigPath: z.string().max(1000),
  }),
  film: z.object({
    transparent: z.boolean(),
    exposure: num,
    pixelFilter: z.string().max(1000),
    pixelFilterWidth: num,
    overscanPercent: num,
    motionBlurShutter: num,
    rollingShutter: z.string().max(1000),
  }),
  performance: z.object({
    tileSize: num,
    persistentData: z.boolean(),
    simplifySubdiv: num,
    simplifyTextureLimit: num,
    simplifyChildParticles: num,
    memoryLimitMb: num,
    queuePriority: num,
  }),
  freestyle: z.object({
    enabled: z.boolean(),
    lineSets: z.array(z.unknown()).max(512),
    lineStyles: z.array(z.unknown()).max(512),
  }),
  lightLinking: z.array(z.unknown()).max(512),
  shadowCatcherObjectIds: z.array(z.unknown()).max(512),
  holdoutObjectIds: z.array(z.unknown()).max(512),
  lightGroups: z.array(z.unknown()).max(512),
  stereoscopy: z.object({
    enabled: z.boolean(),
    mode: z.string().max(1000),
    convergenceDistance: num,
    interocularDistance: num,
  }),
  camera: z.object({
    panoramic: z.string().max(1000),
    depthOfField: z.boolean(),
    fStop: num,
    focusDistance: num,
    apertureBlades: num,
    apertureRotation: num,
    apertureRatio: num,
    shiftX: num,
    shiftY: num,
    sensorFit: z.string().max(1000),
  }),
  volumetrics: z.object({
    stepRate: num,
    maxSteps: num,
    volumeShadows: z.boolean(),
    eeveeTileSize: num,
    eeveeSamples: num,
  }),
  hair: z.object({
    subdivisions: num,
    shape: z.string().max(1000),
    rootRadius: num,
    tipRadius: num,
  }),
  subsurface: z.object({ method: z.string().max(1000), anisotropy: num, ior: num }),
  caustics: z.object({ reflective: z.boolean(), refractive: z.boolean(), mneeShadow: z.boolean() }),
  sound: z.object({
    device: z.string().max(1000),
    mixdownFormat: z.string().max(1000),
    sync: z.boolean(),
    doppler: z.boolean(),
  }),
  viewLayers: z.array(z.unknown()).max(512),
  activeViewLayerId: z.string().max(1000),
  slots: z.array(z.unknown()).max(512),
  activeSlotId: z.string().max(1000),
  jobs: z.array(z.unknown()).max(512),
  compositor: z.object({
    useNodes: z.boolean(),
    backdrop: z.boolean(),
    realtimePreview: z.boolean(),
    nodes: z.array(z.unknown()).max(512),
    links: z.array(z.unknown()).max(512),
  }),
});

async function loadDocument(userId: string, sceneId: number) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  normalizeRender(document);
  return document;
}

export const renderProcedures = {
  renderSettings: protectedProcedure.input(sceneRef).query(async ({ ctx, input }) => {
    const document = await loadDocument(ctx.session.user.id, input.sceneId);
    return {
      render: document.render,
      catalogue: RENDER_CATALOGUE,
      compositorCatalogue: COMPOSITOR_CATALOGUE,
    };
  }),
  renderPlan: protectedProcedure
    .input(
      sceneRef.extend({ frame: num.optional(), width: num.optional(), height: num.optional() }),
    )
    .query(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      const evaluation = evaluateCompositor(document, {
        frame: input.frame,
        width: input.width,
        height: input.height,
      });
      const { buffer: _buffer, ...summary } = evaluation;
      return { plan: renderPlan(document, input.frame), evaluation: summary };
    }),
  renderOperator: protectedProcedure
    .input(
      sceneRef.extend({
        operator: z.enum(RENDER_CATALOGUE.operators),
        name: z.string().max(200).optional(),
        frame: num.optional(),
        viewLayerId: id.optional(),
        pass: z.enum(RENDER_CATALOGUE.passes).optional(),
        nodeId: id.optional(),
        nodeType: z.string().max(64).optional(),
        linkId: id.optional(),
        fromNodeId: id.optional(),
        fromSocket: z.string().max(64).optional(),
        toNodeId: id.optional(),
        toSocket: z.string().max(64).optional(),
        jobId: id.optional(),
        slotId: id.optional(),
        objectId: id.optional(),
        lightId: id.optional(),
        collectionId: id.optional(),
        amount: num.optional(),
        settings: z.record(z.string().max(64), z.unknown()).optional(),
        viewLayer: z.record(z.string().max(64), z.unknown()).optional(),
        node: z.record(z.string().max(64), z.unknown()).optional(),
        segments: z
          .array(z.tuple([num, num, num, num]))
          .max(10000)
          .optional(),
        sceneName: z.string().max(200).optional(),
        cameraName: z.string().max(200).optional(),
        notes: z.string().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      let result: ReturnType<typeof applyRenderOperator>;
      try {
        const { sceneId: _sceneId, operator, ...options } = input;
        result = applyRenderOperator(document, operator, options as never);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Render operator failed',
        });
      }
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return {
        scene,
        message: result.message,
        plan: result.plan,
        evaluation: result.evaluation,
        svg: result.svg,
        stamp: result.stamp,
        render: document.render,
        catalogue: RENDER_CATALOGUE,
      };
    }),
};
