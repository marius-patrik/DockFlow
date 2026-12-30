import type {
  BlenderCompositorLink,
  BlenderCompositorNode,
  BlenderRenderPass,
  BlenderRenderSettings,
  BlenderSceneDocument,
  BlenderViewLayer,
} from '../scene-types';
import { arr } from './arr';
import { bool } from './bool';
import { clamp } from './clamp';
import { defaultRenderSettings } from './default-render-settings';
import { int } from './int';
import { newId } from './new-id';
import { obj } from './obj';
import { oneOf } from './one-of';
import { normalizedSettings, RENDER_CATALOGUE } from './render-catalogue';
import { rgba } from './rgba';
import { str } from './str';
import { strList } from './str-list';

export function normalizeRender(document: BlenderSceneDocument): BlenderRenderSettings {
  if (document.render && normalizedSettings.has(document.render)) return document.render;
  const d = defaultRenderSettings();
  const r = obj(document.render);
  const eevee = obj(r.eevee);
  const cycles = obj(r.cycles);
  const workbench = obj(r.workbench);
  const output = obj(r.output);
  const border = obj(output.border);
  const colour = obj(r.colourManagement);
  const film = obj(r.film);
  const performance = obj(r.performance);
  const freestyle = obj(r.freestyle);
  const stereo = obj(r.stereoscopy);
  const camera = obj(r.camera);
  const volumetrics = obj(r.volumetrics);
  const hair = obj(r.hair);
  const subsurface = obj(r.subsurface);
  const caustics = obj(r.caustics);
  const sound = obj(r.sound);
  const compositor = obj(r.compositor);

  const viewLayers: BlenderViewLayer[] = arr(r.viewLayers)
    .slice(0, 64)
    .map((raw, index) => {
      const layer = obj(raw);
      const passes = [
        ...new Set(
          arr(layer.passes).filter((p): p is BlenderRenderPass =>
            (RENDER_CATALOGUE.passes as readonly string[]).includes(p as string),
          ),
        ),
      ];
      return {
        id: str(layer.id, `view-layer-${index}`),
        name: str(layer.name, `ViewLayer ${index + 1}`, 200),
        useForRendering: bool(layer.useForRendering, true),
        passes: passes.length > 0 ? passes : (['combined'] as BlenderRenderPass[]),
        aovs: arr(layer.aovs)
          .slice(0, 128)
          .map((rawAov) => {
            const aov = obj(rawAov);
            return {
              name: str(aov.name, 'AOV', 200),
              type: oneOf(aov.type, ['colour', 'value'] as const, 'colour'),
            };
          }),
        overrideMaterialId: str(layer.overrideMaterialId, ''),
        excludeCollectionIds: strList(layer.excludeCollectionIds),
      };
    });
  if (viewLayers.length === 0) viewLayers.push(...d.viewLayers);
  const seenLayers = new Set<string>();
  for (const layer of viewLayers) {
    if (seenLayers.has(layer.id)) layer.id = newId('view-layer');
    seenLayers.add(layer.id);
  }

  const nodes: BlenderCompositorNode[] = arr(compositor.nodes)
    .slice(0, 512)
    .map((raw, index) => {
      const node = obj(raw);
      const params: Record<string, number> = {};
      for (const [key, value] of Object.entries(obj(node.params)).slice(0, 64)) {
        if (typeof value === 'number' && Number.isFinite(value)) {
          params[key.slice(0, 64)] = clamp(value, -1e6, 1e6, 0);
        }
      }
      const position = arr(node.position);
      return {
        id: str(node.id, `node-${index}`),
        type: str(node.type, 'rgb', 64),
        name: str(node.name, str(node.type, 'Node', 64), 200),
        position: [
          clamp(position[0], -10000, 10000, index * 220),
          clamp(position[1], -10000, 10000, 0),
        ] as [number, number],
        mute: bool(node.mute, false),
        params,
        color: rgba(node.color, [0, 0, 0, 1]),
        text: typeof node.text === 'string' ? node.text.slice(0, 2000) : '',
      };
    });
  const nodeIds = new Set<string>();
  for (const node of nodes) {
    if (nodeIds.has(node.id)) node.id = newId('node');
    nodeIds.add(node.id);
  }
  const links: BlenderCompositorLink[] = arr(compositor.links)
    .slice(0, 2048)
    .map((raw, index) => {
      const link = obj(raw);
      return {
        id: str(link.id, `link-${index}`),
        fromNodeId: str(link.fromNodeId, ''),
        fromSocket: str(link.fromSocket, 'image', 64),
        toNodeId: str(link.toNodeId, ''),
        toSocket: str(link.toSocket, 'image', 64),
      };
    })
    .filter((link) => nodeIds.has(link.fromNodeId) && nodeIds.has(link.toNodeId));

  const settings: BlenderRenderSettings = {
    engine: oneOf(r.engine, RENDER_CATALOGUE.engines, d.engine),
    eevee: {
      shadowCubeSize: int(eevee.shadowCubeSize, 64, 4096, d.eevee.shadowCubeSize),
      shadowCascadeSize: int(eevee.shadowCascadeSize, 64, 4096, d.eevee.shadowCascadeSize),
      softShadows: bool(eevee.softShadows, d.eevee.softShadows),
      lightBleedBias: clamp(eevee.lightBleedBias, 0, 1, 0),
      ambientOcclusion: bool(eevee.ambientOcclusion, true),
      bloom: bool(eevee.bloom, false),
      depthOfField: bool(eevee.depthOfField, false),
      motionBlur: bool(eevee.motionBlur, false),
      screenSpaceRefraction: bool(eevee.screenSpaceRefraction, false),
      screenSpaceReflection: bool(eevee.screenSpaceReflection, true),
      volumetrics: bool(eevee.volumetrics, false),
      hair: bool(eevee.hair, true),
      overscanPercent: clamp(eevee.overscanPercent, 0, 100, 0),
    },
    cycles: {
      device: oneOf(cycles.device, ['cpu', 'gpu'] as const, 'cpu'),
      samples: int(cycles.samples, 1, 1048576, 128),
      adaptiveSampling: bool(cycles.adaptiveSampling, true),
      noiseThreshold: clamp(cycles.noiseThreshold, 0, 1, 0.01),
      minSamples: int(cycles.minSamples, 0, 1048576, 0),
      timeLimitSeconds: clamp(cycles.timeLimitSeconds, 0, 86400, 0),
      seed: int(cycles.seed, 0, 2147483647, 0),
      animatedSeed: bool(cycles.animatedSeed, false),
      maxBounces: int(cycles.maxBounces, 0, 1024, 12),
      diffuseBounces: int(cycles.diffuseBounces, 0, 1024, 4),
      glossyBounces: int(cycles.glossyBounces, 0, 1024, 4),
      transmissionBounces: int(cycles.transmissionBounces, 0, 1024, 12),
      volumeBounces: int(cycles.volumeBounces, 0, 1024, 0),
      transparentBounces: int(cycles.transparentBounces, 0, 1024, 8),
      clampDirect: clamp(cycles.clampDirect, 0, 1e6, 0),
      clampIndirect: clamp(cycles.clampIndirect, 0, 1e6, 0),
      causticsReflective: bool(cycles.causticsReflective, true),
      causticsRefractive: bool(cycles.causticsRefractive, true),
      filterGlossy: clamp(cycles.filterGlossy, 0, 100, 1),
      multipleImportanceSampling: bool(cycles.multipleImportanceSampling, true),
      lightPortals: bool(cycles.lightPortals, false),
      pathGuiding: bool(cycles.pathGuiding, false),
      denoiseViewport: bool(cycles.denoiseViewport, true),
      denoiseRender: bool(cycles.denoiseRender, true),
      denoisePrefilter: oneOf(
        cycles.denoisePrefilter,
        ['none', 'fast', 'accurate'] as const,
        'accurate',
      ),
      denoisePasses: oneOf(
        cycles.denoisePasses,
        ['rgb', 'rgbAlbedo', 'rgbAlbedoNormal'] as const,
        'rgbAlbedoNormal',
      ),
    },
    workbench: {
      lighting: oneOf(workbench.lighting, ['studio', 'matcap', 'flat'] as const, 'studio'),
      matcap: str(workbench.matcap, d.workbench.matcap, 200),
      colourMode: oneOf(
        workbench.colourMode,
        ['material', 'object', 'vertex', 'single', 'random', 'texture'] as const,
        'material',
      ),
      cavity: bool(workbench.cavity, true),
      shadow: bool(workbench.shadow, true),
      antiAliasing: oneOf(workbench.antiAliasing, ['taa', 'fxaa', 'off'] as const, 'taa'),
      outline: bool(workbench.outline, false),
    },
    output: {
      width: int(output.width, 4, 65536, 1920),
      height: int(output.height, 4, 65536, 1080),
      percentage: int(output.percentage, 1, 1000, 100),
      aspectX: clamp(output.aspectX, 0.01, 100, 1),
      aspectY: clamp(output.aspectY, 0.01, 100, 1),
      border: {
        enabled: bool(border.enabled, false),
        minX: clamp(border.minX, 0, 1, 0),
        minY: clamp(border.minY, 0, 1, 0),
        maxX: clamp(border.maxX, 0, 1, 1),
        maxY: clamp(border.maxY, 0, 1, 1),
      },
      cropToBorder: bool(output.cropToBorder, false),
      frameStart: int(output.frameStart, -100000, 100000, 1),
      frameEnd: int(output.frameEnd, -100000, 100000, 250),
      frameStep: int(output.frameStep, 1, 1000, 1),
      frameMapOld: int(output.frameMapOld, 1, 100000, 100),
      frameMapNew: int(output.frameMapNew, 1, 100000, 100),
      pathPattern: str(output.pathPattern, d.output.pathPattern, 1000),
      format: oneOf(output.format, RENDER_CATALOGUE.formats, 'png'),
      colourDepth:
        oneOf(String(output.colourDepth), ['8', '16', '32'] as const, '8') === '8'
          ? 8
          : output.colourDepth === 32
            ? 32
            : 16,
      compression: int(output.compression, 0, 100, 15),
      ffmpegContainer: oneOf(output.ffmpegContainer, ['mp4', 'mkv', 'webm', 'mov'] as const, 'mp4'),
      ffmpegCodec: oneOf(output.ffmpegCodec, ['h264', 'h265', 'vp9', 'av1'] as const, 'h264'),
      rateControl: oneOf(
        output.rateControl,
        ['constantBitrate', 'variableBitrate', 'lossless'] as const,
        'variableBitrate',
      ),
      audioCodec: oneOf(output.audioCodec, ['aac', 'mp3', 'opus', 'none'] as const, 'aac'),
      metadata: bool(output.metadata, true),
    },
    colourManagement: {
      displayDevice: str(colour.displayDevice, 'sRGB', 100),
      viewTransform: oneOf(colour.viewTransform, RENDER_CATALOGUE.viewTransforms, 'agx'),
      look: oneOf(
        colour.look,
        [
          'none',
          'veryLowContrast',
          'lowContrast',
          'mediumContrast',
          'highContrast',
          'veryHighContrast',
        ] as const,
        'none',
      ),
      exposure: clamp(colour.exposure, -32, 32, 0),
      gamma: clamp(colour.gamma, 0.01, 10, 1),
      sequencerColourSpace: str(colour.sequencerColourSpace, 'sRGB', 100),
      ocioConfigPath:
        typeof colour.ocioConfigPath === 'string' ? colour.ocioConfigPath.slice(0, 1000) : '',
    },
    film: {
      transparent: bool(film.transparent, false),
      exposure: clamp(film.exposure, 0, 100, 1),
      pixelFilter: oneOf(
        film.pixelFilter,
        ['blackmanHarris', 'gaussian', 'box'] as const,
        'blackmanHarris',
      ),
      pixelFilterWidth: clamp(film.pixelFilterWidth, 0.01, 10, 1.5),
      overscanPercent: clamp(film.overscanPercent, 0, 100, 0),
      motionBlurShutter: clamp(film.motionBlurShutter, 0, 2, 0.5),
      rollingShutter: oneOf(film.rollingShutter, ['none', 'topToBottom'] as const, 'none'),
    },
    performance: {
      tileSize: int(performance.tileSize, 8, 8192, 256),
      persistentData: bool(performance.persistentData, false),
      simplifySubdiv: int(performance.simplifySubdiv, 0, 12, 6),
      simplifyTextureLimit: int(performance.simplifyTextureLimit, 0, 16384, 0),
      simplifyChildParticles: clamp(performance.simplifyChildParticles, 0, 1, 1),
      memoryLimitMb: int(performance.memoryLimitMb, 0, 1048576, 0),
      queuePriority: int(performance.queuePriority, -100, 100, 0),
    },
    freestyle: {
      enabled: bool(freestyle.enabled, false),
      lineSets: arr(freestyle.lineSets)
        .slice(0, 128)
        .map((raw, index) => {
          const set = obj(raw);
          return {
            id: str(set.id, `line-set-${index}`),
            name: str(set.name, `LineSet ${index + 1}`, 200),
            collectionId: str(set.collectionId, ''),
            silhouette: bool(set.silhouette, true),
            crease: bool(set.crease, true),
            border: bool(set.border, true),
          };
        }),
      lineStyles: arr(freestyle.lineStyles)
        .slice(0, 128)
        .map((raw, index) => {
          const style = obj(raw);
          const color = arr(style.color);
          return {
            id: str(style.id, `line-style-${index}`),
            name: str(style.name, `LineStyle ${index + 1}`, 200),
            color: [
              clamp(color[0], 0, 1, 0),
              clamp(color[1], 0, 1, 0),
              clamp(color[2], 0, 1, 0),
            ] as [number, number, number],
            alpha: clamp(style.alpha, 0, 1, 1),
            thickness: clamp(style.thickness, 0.01, 100, 1),
            chaining: bool(style.chaining, true),
            splitting: bool(style.splitting, false),
          };
        }),
    },
    lightLinking: arr(r.lightLinking)
      .slice(0, 512)
      .map((raw) => {
        const link = obj(raw);
        return {
          lightId: str(link.lightId, ''),
          includeCollectionIds: strList(link.includeCollectionIds),
          excludeCollectionIds: strList(link.excludeCollectionIds),
          shadowCollectionIds: strList(link.shadowCollectionIds),
        };
      })
      .filter((link) => link.lightId.length > 0),
    shadowCatcherObjectIds: strList(r.shadowCatcherObjectIds),
    holdoutObjectIds: strList(r.holdoutObjectIds),
    lightGroups: arr(r.lightGroups)
      .slice(0, 128)
      .map((raw, index) => {
        const group = obj(raw);
        return {
          id: str(group.id, `light-group-${index}`),
          name: str(group.name, `LightGroup ${index + 1}`, 200),
          objectIds: strList(group.objectIds),
        };
      }),
    stereoscopy: {
      enabled: bool(stereo.enabled, false),
      mode: oneOf(stereo.mode, ['sideBySide', 'anaglyph', 'spherical'] as const, 'sideBySide'),
      convergenceDistance: clamp(stereo.convergenceDistance, 0.001, 1000, 1.95),
      interocularDistance: clamp(stereo.interocularDistance, 0.001, 10, 0.065),
    },
    camera: {
      panoramic: oneOf(
        camera.panoramic,
        ['none', 'equirectangular', 'fisheye', 'mirrorBall'] as const,
        'none',
      ),
      depthOfField: bool(camera.depthOfField, false),
      fStop: clamp(camera.fStop, 0.1, 64, 2.8),
      focusDistance: clamp(camera.focusDistance, 0.001, 100000, 10),
      apertureBlades: int(camera.apertureBlades, 0, 32, 0),
      apertureRotation: clamp(camera.apertureRotation, -Math.PI * 2, Math.PI * 2, 0),
      apertureRatio: clamp(camera.apertureRatio, 0.01, 10, 1),
      shiftX: clamp(camera.shiftX, -10, 10, 0),
      shiftY: clamp(camera.shiftY, -10, 10, 0),
      sensorFit: oneOf(camera.sensorFit, ['horizontal', 'vertical', 'auto'] as const, 'auto'),
    },
    volumetrics: {
      stepRate: clamp(volumetrics.stepRate, 0.001, 100, 1),
      maxSteps: int(volumetrics.maxSteps, 1, 100000, 1024),
      volumeShadows: bool(volumetrics.volumeShadows, true),
      eeveeTileSize: int(volumetrics.eeveeTileSize, 1, 64, 8),
      eeveeSamples: int(volumetrics.eeveeSamples, 1, 4096, 64),
    },
    hair: {
      subdivisions: int(hair.subdivisions, 0, 16, 3),
      shape: oneOf(hair.shape, ['ribbon', '3d'] as const, 'ribbon'),
      rootRadius: clamp(hair.rootRadius, 0, 10, 0.01),
      tipRadius: clamp(hair.tipRadius, 0, 10, 0),
    },
    subsurface: {
      method: oneOf(
        subsurface.method,
        ['randomWalk', 'randomWalkSkin', 'christensenBurley'] as const,
        'randomWalk',
      ),
      anisotropy: clamp(subsurface.anisotropy, -1, 1, 0),
      ior: clamp(subsurface.ior, 1, 3, 1.4),
    },
    caustics: {
      reflective: bool(caustics.reflective, true),
      refractive: bool(caustics.refractive, true),
      mneeShadow: bool(caustics.mneeShadow, false),
    },
    sound: {
      device: str(sound.device, 'default', 100),
      mixdownFormat: oneOf(sound.mixdownFormat, ['wav', 'mp3', 'ogg', 'flac'] as const, 'wav'),
      sync: bool(sound.sync, false),
      doppler: bool(sound.doppler, false),
    },
    viewLayers,
    activeViewLayerId: viewLayers.some((layer) => layer.id === r.activeViewLayerId)
      ? (r.activeViewLayerId as string)
      : (viewLayers[0]?.id ?? 'view-layer'),
    slots: arr(r.slots)
      .slice(0, 64)
      .map((raw, index) => {
        const slot = obj(raw);
        return {
          id: str(slot.id, `slot-${index}`),
          name: str(slot.name, `Slot ${index + 1}`, 200),
          frame: int(slot.frame, -100000, 100000, 1),
          engine: oneOf(slot.engine, RENDER_CATALOGUE.engines, 'eevee'),
          width: int(slot.width, 1, 65536, 1920),
          height: int(slot.height, 1, 65536, 1080),
          stamp: typeof slot.stamp === 'string' ? slot.stamp.slice(0, 2000) : '',
          meanColor: rgba(slot.meanColor, [0, 0, 0, 1]),
        };
      }),
    activeSlotId: typeof r.activeSlotId === 'string' ? r.activeSlotId : '',
    jobs: arr(r.jobs)
      .slice(0, 256)
      .map((raw, index) => {
        const job = obj(raw);
        return {
          id: str(job.id, `job-${index}`),
          name: str(job.name, `Render job ${index + 1}`, 200),
          frameStart: int(job.frameStart, -100000, 100000, 1),
          frameEnd: int(job.frameEnd, -100000, 100000, 1),
          frameStep: int(job.frameStep, 1, 1000, 1),
          priority: int(job.priority, -100, 100, 0),
          status: oneOf(
            job.status,
            ['queued', 'running', 'done', 'cancelled', 'failed'] as const,
            'queued',
          ),
          tilesDone: int(job.tilesDone, 0, 1000000, 0),
          tilesTotal: int(job.tilesTotal, 0, 1000000, 0),
          framesDone: int(job.framesDone, 0, 100000, 0),
        };
      }),
    compositor: {
      useNodes: bool(compositor.useNodes, true),
      backdrop: bool(compositor.backdrop, false),
      realtimePreview: bool(compositor.realtimePreview, false),
      nodes: nodes.length > 0 ? nodes : d.compositor.nodes,
      links: nodes.length > 0 ? links : d.compositor.links,
    },
  };
  if (settings.output.frameEnd < settings.output.frameStart) {
    settings.output.frameEnd = settings.output.frameStart;
  }
  document.render = settings;
  normalizedSettings.add(settings);
  return settings;
}
