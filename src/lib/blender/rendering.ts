import type {
  BlenderCompositorLink,
  BlenderCompositorNode,
  BlenderRenderFormat,
  BlenderRenderPass,
  BlenderRenderSettings,
  BlenderSceneDocument,
  BlenderViewLayer,
} from './scene-types';

/** Rendering & Compositor engine (slice 33, §15): settings model,
 * render plan, colour-management transforms, compositor graph
 * evaluation over RGBA float buffers, job queue, freestyle SVG.
 * Pure + shared client/server; edits run server-side. */

export const RENDER_CATALOGUE = {
  engines: ['eevee', 'cycles', 'workbench'],
  viewTransforms: ['agx', 'filmic', 'standard', 'pbrNeutral', 'raw', 'falseColour'],
  formats: [
    'png',
    'jpeg',
    'tiff',
    'openExr',
    'openExrMultilayer',
    'dpx',
    'cineon',
    'hdr',
    'webp',
    'bmp',
    'tga',
    'ffmpeg',
  ],
  passes: [
    'combined',
    'z',
    'mist',
    'normal',
    'vector',
    'uv',
    'diffuseDirect',
    'diffuseIndirect',
    'diffuseColour',
    'glossyDirect',
    'glossyIndirect',
    'glossyColour',
    'transmissionDirect',
    'transmissionIndirect',
    'transmissionColour',
    'volumeDirect',
    'volumeIndirect',
    'emission',
    'environment',
    'shadow',
    'ao',
    'cryptomatteObject',
    'cryptomatteMaterial',
    'cryptomatteAsset',
    'denoisingData',
  ],
  operators: [
    'updateSettings',
    'addViewLayer',
    'updateViewLayer',
    'deleteViewLayer',
    'togglePass',
    'addAov',
    'removeAov',
    'addCompositorNode',
    'removeCompositorNode',
    'updateCompositorNode',
    'linkCompositor',
    'unlinkCompositor',
    'addLineSet',
    'addLineStyle',
    'toggleLightLink',
    'toggleShadowCatcher',
    'toggleHoldout',
    'queueJob',
    'advanceJob',
    'cancelJob',
    'resumeJob',
    'addSlot',
    'deleteSlot',
    'freestyleSvg',
    'metadataStamp',
  ],
} as const;

export type RenderOperator = (typeof RENDER_CATALOGUE.operators)[number];

const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
};
const int = (value: unknown, min: number, max: number, fallback: number): number =>
  Math.round(clamp(value, min, max, fallback));
const bool = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;
const str = (value: unknown, fallback: string, max = 500): string =>
  typeof value === 'string' && value.length > 0 ? value.slice(0, max) : fallback;
const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
const obj = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const strList = (value: unknown, max = 512): string[] =>
  [
    ...new Set(
      arr(value)
        .filter((v): v is string => typeof v === 'string')
        .map((v) => v.slice(0, 100)),
    ),
  ].slice(0, max);
const rgba = (value: unknown, fallback: [number, number, number, number]) => {
  const a = arr(value);
  return [0, 1, 2, 3].map((i) => clamp(a[i], 0, 1, fallback[i] ?? 0)) as [
    number,
    number,
    number,
    number,
  ];
};

let counter = 0;
const newId = (prefix: string): string => `${prefix}-${Date.now().toString(36)}-${counter++}`;

export function defaultRenderSettings(): BlenderRenderSettings {
  return {
    engine: 'eevee',
    eevee: {
      shadowCubeSize: 1024,
      shadowCascadeSize: 1024,
      softShadows: true,
      lightBleedBias: 0,
      ambientOcclusion: true,
      bloom: false,
      depthOfField: false,
      motionBlur: false,
      screenSpaceRefraction: false,
      screenSpaceReflection: true,
      volumetrics: false,
      hair: true,
      overscanPercent: 0,
    },
    cycles: {
      device: 'cpu',
      samples: 128,
      adaptiveSampling: true,
      noiseThreshold: 0.01,
      minSamples: 0,
      timeLimitSeconds: 0,
      seed: 0,
      animatedSeed: false,
      maxBounces: 12,
      diffuseBounces: 4,
      glossyBounces: 4,
      transmissionBounces: 12,
      volumeBounces: 0,
      transparentBounces: 8,
      clampDirect: 0,
      clampIndirect: 0,
      causticsReflective: true,
      causticsRefractive: true,
      filterGlossy: 1,
      multipleImportanceSampling: true,
      lightPortals: false,
      pathGuiding: false,
      denoiseViewport: true,
      denoiseRender: true,
      denoisePrefilter: 'accurate',
      denoisePasses: 'rgbAlbedoNormal',
    },
    workbench: {
      lighting: 'studio',
      matcap: 'basic_1.exr',
      colourMode: 'material',
      cavity: true,
      shadow: true,
      antiAliasing: 'taa',
      outline: false,
    },
    output: {
      width: 1920,
      height: 1080,
      percentage: 100,
      aspectX: 1,
      aspectY: 1,
      border: { enabled: false, minX: 0, minY: 0, maxX: 1, maxY: 1 },
      cropToBorder: false,
      frameStart: 1,
      frameEnd: 250,
      frameStep: 1,
      frameMapOld: 100,
      frameMapNew: 100,
      pathPattern: '/tmp/render_####',
      format: 'png',
      colourDepth: 8,
      compression: 15,
      ffmpegContainer: 'mp4',
      ffmpegCodec: 'h264',
      rateControl: 'variableBitrate',
      audioCodec: 'aac',
      metadata: true,
    },
    colourManagement: {
      displayDevice: 'sRGB',
      viewTransform: 'agx',
      look: 'none',
      exposure: 0,
      gamma: 1,
      sequencerColourSpace: 'sRGB',
      ocioConfigPath: '',
    },
    film: {
      transparent: false,
      exposure: 1,
      pixelFilter: 'blackmanHarris',
      pixelFilterWidth: 1.5,
      overscanPercent: 0,
      motionBlurShutter: 0.5,
      rollingShutter: 'none',
    },
    performance: {
      tileSize: 256,
      persistentData: false,
      simplifySubdiv: 6,
      simplifyTextureLimit: 0,
      simplifyChildParticles: 1,
      memoryLimitMb: 0,
      queuePriority: 0,
    },
    freestyle: { enabled: false, lineSets: [], lineStyles: [] },
    lightLinking: [],
    shadowCatcherObjectIds: [],
    holdoutObjectIds: [],
    lightGroups: [],
    stereoscopy: {
      enabled: false,
      mode: 'sideBySide',
      convergenceDistance: 1.95,
      interocularDistance: 0.065,
    },
    camera: {
      panoramic: 'none',
      depthOfField: false,
      fStop: 2.8,
      focusDistance: 10,
      apertureBlades: 0,
      apertureRotation: 0,
      apertureRatio: 1,
      shiftX: 0,
      shiftY: 0,
      sensorFit: 'auto',
    },
    volumetrics: {
      stepRate: 1,
      maxSteps: 1024,
      volumeShadows: true,
      eeveeTileSize: 8,
      eeveeSamples: 64,
    },
    hair: { subdivisions: 3, shape: 'ribbon', rootRadius: 0.01, tipRadius: 0 },
    subsurface: { method: 'randomWalk', anisotropy: 0, ior: 1.4 },
    caustics: { reflective: true, refractive: true, mneeShadow: false },
    sound: { device: 'default', mixdownFormat: 'wav', sync: false, doppler: false },
    viewLayers: [
      {
        id: 'view-layer',
        name: 'ViewLayer',
        useForRendering: true,
        passes: ['combined'],
        aovs: [],
        overrideMaterialId: '',
        excludeCollectionIds: [],
      },
    ],
    activeViewLayerId: 'view-layer',
    slots: [],
    activeSlotId: '',
    jobs: [],
    compositor: {
      useNodes: true,
      backdrop: false,
      realtimePreview: false,
      nodes: [
        {
          id: 'render-layers',
          type: 'renderLayers',
          name: 'Render Layers',
          position: [0, 0],
          mute: false,
          params: {},
          color: [0, 0, 0, 1],
          text: '',
        },
        {
          id: 'composite',
          type: 'composite',
          name: 'Composite',
          position: [300, 0],
          mute: false,
          params: {},
          color: [0, 0, 0, 1],
          text: '',
        },
      ],
      links: [
        {
          id: 'link-default',
          fromNodeId: 'render-layers',
          fromSocket: 'image',
          toNodeId: 'composite',
          toSocket: 'image',
        },
      ],
    },
  };
}

/** Junk-tolerant normalisation: persisted/legacy shapes parse
 * defensively, unknown keys dropped, values clamped. */
const normalizedSettings = new WeakSet<object>();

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

const FORMAT_EXTENSIONS: Record<BlenderRenderFormat, string> = {
  png: 'png',
  jpeg: 'jpg',
  tiff: 'tif',
  openExr: 'exr',
  openExrMultilayer: 'exr',
  dpx: 'dpx',
  cineon: 'cin',
  hdr: 'hdr',
  webp: 'webp',
  bmp: 'bmp',
  tga: 'tga',
  ffmpeg: 'mp4',
};

/** Output filename for a frame: `####` runs become zero-padded frame
 * numbers (Blender convention); no `#` appends the frame. */
export function renderOutputPath(settings: BlenderRenderSettings, frame: number): string {
  const { pathPattern, format, ffmpegContainer } = settings.output;
  const extension = format === 'ffmpeg' ? ffmpegContainer : FORMAT_EXTENSIONS[format];
  let path = pathPattern;
  if (/#/.test(path)) {
    path = path.replace(/#+/g, (run) => String(Math.abs(frame)).padStart(run.length, '0'));
    if (frame < 0) path = path.replace(/(\d+)(?!.*\d)/, '-$1');
  } else if (format !== 'ffmpeg') {
    path = `${path}${String(frame).padStart(4, '0')}`;
  }
  return /\.[a-z0-9]+$/i.test(path) ? path : `${path}.${extension}`;
}

export interface RenderPlan {
  engine: BlenderRenderSettings['engine'];
  width: number;
  height: number;
  borderRect: { x: number; y: number; width: number; height: number } | null;
  tileColumns: number;
  tileRows: number;
  tilesPerFrame: number;
  frames: number[];
  frameCount: number;
  outputPaths: string[];
  viewLayers: { id: string; name: string; passes: BlenderRenderPass[]; aovs: string[] }[];
  passCount: number;
  estimatedSamples: number;
  estimatedMemoryMb: number;
  seed: number;
  warnings: string[];
}

/** Deterministic render plan from settings: resolution, border,
 * tiles, frames, outputs, passes, sample/memory estimates. */
export function renderPlan(document: BlenderSceneDocument, frame = 1): RenderPlan {
  const settings = normalizeRender(document);
  const { output } = settings;
  const width = Math.max(1, Math.round((output.width * output.percentage) / 100));
  const height = Math.max(1, Math.round((output.height * output.percentage) / 100));
  const border = output.border;
  const borderRect = border.enabled
    ? {
        x: Math.floor(Math.min(border.minX, border.maxX) * width),
        y: Math.floor(Math.min(border.minY, border.maxY) * height),
        width: Math.max(1, Math.round(Math.abs(border.maxX - border.minX) * width)),
        height: Math.max(1, Math.round(Math.abs(border.maxY - border.minY) * height)),
      }
    : null;
  const renderWidth = output.cropToBorder && borderRect ? borderRect.width : width;
  const renderHeight = output.cropToBorder && borderRect ? borderRect.height : height;
  const tileColumns = Math.max(1, Math.ceil(renderWidth / settings.performance.tileSize));
  const tileRows = Math.max(1, Math.ceil(renderHeight / settings.performance.tileSize));
  const frames: number[] = [];
  for (
    let f = output.frameStart;
    f <= output.frameEnd && frames.length < 10000;
    f += output.frameStep
  ) {
    frames.push(Math.round((f * output.frameMapNew) / output.frameMapOld));
  }
  const layers = settings.viewLayers.filter((layer) => layer.useForRendering);
  const passCount = layers.reduce((sum, layer) => sum + layer.passes.length + layer.aovs.length, 0);
  const cycles = settings.cycles;
  const estimatedSamples =
    settings.engine === 'cycles'
      ? cycles.adaptiveSampling && cycles.noiseThreshold > 0
        ? Math.max(
            cycles.minSamples,
            Math.min(
              cycles.samples,
              Math.ceil(1 / (cycles.noiseThreshold * cycles.noiseThreshold) / 100),
            ),
          )
        : cycles.samples
      : 1;
  const bytesPerPixel = (output.colourDepth / 8) * 4 * Math.max(1, passCount);
  const estimatedMemoryMb =
    Math.round(((renderWidth * renderHeight * bytesPerPixel) / 1048576) * 10) / 10;
  const warnings: string[] = [];
  if (settings.film.transparent && (output.format === 'jpeg' || output.format === 'bmp')) {
    warnings.push('Transparent film needs an alpha-capable format (PNG/OpenEXR/WebP).');
  }
  if (output.format === 'ffmpeg' && frames.length <= 1) {
    warnings.push('FFmpeg video output with a single frame; widen the frame range.');
  }
  if (output.format === 'openExrMultilayer' && passCount <= 1) {
    warnings.push('Multilayer OpenEXR with one pass; enable more passes or use single-layer EXR.');
  }
  if (settings.engine === 'cycles' && cycles.device === 'gpu') {
    warnings.push('GPU device selected; no GPU render backend on this host yet, CPU plan shown.');
  }
  if (
    settings.performance.memoryLimitMb > 0 &&
    estimatedMemoryMb > settings.performance.memoryLimitMb
  ) {
    warnings.push(
      `Estimated ${estimatedMemoryMb} MB exceeds the ${settings.performance.memoryLimitMb} MB memory limit.`,
    );
  }
  if (layers.length === 0) warnings.push('No view layer is enabled for rendering.');
  return {
    engine: settings.engine,
    width: renderWidth,
    height: renderHeight,
    borderRect,
    tileColumns,
    tileRows,
    tilesPerFrame: tileColumns * tileRows,
    frames,
    frameCount: frames.length,
    outputPaths:
      output.format === 'ffmpeg'
        ? [renderOutputPath(settings, frames[0] ?? frame)]
        : frames.slice(0, 100).map((f) => renderOutputPath(settings, f)),
    viewLayers: layers.map((layer) => ({
      id: layer.id,
      name: layer.name,
      passes: layer.passes,
      aovs: layer.aovs.map((aov) => aov.name),
    })),
    passCount,
    estimatedSamples,
    estimatedMemoryMb,
    seed: cycles.seed + (cycles.animatedSeed ? frame : 0),
    warnings,
  };
}

const LOOK_CONTRAST: Record<BlenderRenderSettings['colourManagement']['look'], number> = {
  none: 1,
  veryLowContrast: 0.7,
  lowContrast: 0.85,
  mediumContrast: 1.1,
  highContrast: 1.25,
  veryHighContrast: 1.45,
};

/** Colour-management view transform over linear RGB. AgX/Filmic are
 * documented sigmoid approximations; Raw is identity (exposure and
 * gamma still apply except in Raw, matching Blender). */
export function applyViewTransform(
  rgb: [number, number, number],
  settings: BlenderRenderSettings,
): [number, number, number] {
  const colour = settings.colourManagement;
  if (colour.viewTransform === 'raw') return [...rgb];
  const exposure = 2 ** colour.exposure * settings.film.exposure;
  const contrast = LOOK_CONTRAST[colour.look];
  const curve = (value: number, channel: number): number => {
    const x = Math.max(0, value * exposure);
    let y: number;
    switch (colour.viewTransform) {
      case 'agx':
        y = x / (x + 0.55) ** 0.92;
        y = Math.min(1, y * 1.12);
        break;
      case 'filmic':
        y = Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14));
        break;
      case 'pbrNeutral': {
        const startCompression = 0.8 - 0.04;
        y =
          x < startCompression
            ? x
            : startCompression +
              (1 - startCompression) * (1 - Math.exp(-(x - startCompression) / 0.25));
        break;
      }
      case 'falseColour': {
        const stops: [number, number, number][] = [
          [0, 0, 0.5],
          [0, 0.5, 1],
          [0, 1, 0.5],
          [0.5, 1, 0],
          [1, 1, 0],
          [1, 0.5, 0],
          [1, 0, 0],
          [1, 1, 1],
        ];
        const scaled = Math.min(0.999, Math.max(0, Math.log2(x + 1) / 4)) * (stops.length - 1);
        const index = Math.floor(scaled);
        const fraction = scaled - index;
        const a = stops[index] ?? stops[0]!;
        const b = stops[index + 1] ?? a;
        return (a[channel] ?? 0) + ((b[channel] ?? 0) - (a[channel] ?? 0)) * fraction;
      }
      default:
        y = Math.min(1, x);
    }
    y = (y - 0.5) * contrast + 0.5;
    return Math.min(1, Math.max(0, y)) ** (1 / colour.gamma);
  };
  return [curve(rgb[0], 0), curve(rgb[1], 1), curve(rgb[2], 2)];
}

/** Metadata stamp text for a render slot. */
export function metadataStamp(
  settings: BlenderRenderSettings,
  frame: number,
  sceneName: string,
  cameraName: string,
  notes: string,
  when: Date,
): string {
  if (!settings.output.metadata) return '';
  const planWidth = Math.round((settings.output.width * settings.output.percentage) / 100);
  const planHeight = Math.round((settings.output.height * settings.output.percentage) / 100);
  return [
    `Scene: ${sceneName}`,
    `Camera: ${cameraName}`,
    `Frame: ${frame}`,
    `Engine: ${settings.engine}`,
    `Resolution: ${planWidth}x${planHeight}`,
    `Date: ${when.toISOString().slice(0, 10)}`,
    `Time: ${when.toISOString().slice(11, 19)}`,
    ...(notes ? [`Notes: ${notes}`] : []),
  ].join(' | ');
}

export interface CompositorNodeSpec {
  type: string;
  category: 'input' | 'colour' | 'filter' | 'vector' | 'converter' | 'output';
  inputs: string[];
  outputs: string[];
  implemented: boolean;
}

const spec = (
  type: string,
  category: CompositorNodeSpec['category'],
  inputs: string[],
  implemented = true,
): CompositorNodeSpec => ({ type, category, inputs, outputs: ['image', 'value'], implemented });

export const COMPOSITOR_CATALOGUE: CompositorNodeSpec[] = [
  spec('renderLayers', 'input', []),
  spec('image', 'input', []),
  spec('movieClip', 'input', [], false),
  spec('mask', 'input', [], false),
  spec('rgb', 'input', []),
  spec('value', 'input', []),
  spec('time', 'input', []),
  spec('sceneTime', 'input', []),
  spec('bokehImage', 'input', [], false),
  spec('texture', 'input', [], false),
  spec('alphaOver', 'colour', ['background', 'foreground', 'factor']),
  spec('colourBalance', 'colour', ['image']),
  spec('colourCorrection', 'colour', ['image']),
  spec('curves', 'colour', ['image']),
  spec('hueCorrect', 'colour', ['image'], false),
  spec('hueSaturationValue', 'colour', ['image']),
  spec('invert', 'colour', ['image']),
  spec('mix', 'colour', ['a', 'b', 'factor']),
  spec('tonemap', 'colour', ['image']),
  spec('zCombine', 'colour', ['a', 'b'], false),
  spec('combineColour', 'colour', ['r', 'g', 'b', 'a']),
  spec('separateColour', 'colour', ['image']),
  spec('setAlpha', 'colour', ['image', 'alpha']),
  spec('premultiplyKey', 'colour', ['image']),
  spec('bilateralBlur', 'filter', ['image'], false),
  spec('blur', 'filter', ['image']),
  spec('bokehBlur', 'filter', ['image'], false),
  spec('defocus', 'filter', ['image'], false),
  spec('denoise', 'filter', ['image'], false),
  spec('despeckle', 'filter', ['image'], false),
  spec('dilateErode', 'filter', ['image']),
  spec('directionalBlur', 'filter', ['image'], false),
  spec('filter', 'filter', ['image'], false),
  spec('glare', 'filter', ['image']),
  spec('inpaint', 'filter', ['image'], false),
  spec('kuwahara', 'filter', ['image'], false),
  spec('pixelate', 'filter', ['image']),
  spec('sunBeams', 'filter', ['image'], false),
  spec('vectorBlur', 'filter', ['image'], false),
  spec('antiAliasing', 'filter', ['image'], false),
  spec('mapUv', 'vector', ['image'], false),
  spec('mapValue', 'vector', ['value']),
  spec('normal', 'vector', ['image'], false),
  spec('normalise', 'vector', ['image']),
  spec('vectorCurves', 'vector', ['image'], false),
  spec('combineXyz', 'vector', ['x', 'y', 'z']),
  spec('separateXyz', 'vector', ['image']),
  spec('mapRange', 'vector', ['value']),
  spec('rotate', 'vector', ['image']),
  spec('scale', 'vector', ['image']),
  spec('translate', 'vector', ['image']),
  spec('transform', 'vector', ['image']),
  spec('flip', 'vector', ['image']),
  spec('crop', 'vector', ['image']),
  spec('lensDistortion', 'vector', ['image'], false),
  spec('movieDistortion', 'vector', ['image'], false),
  spec('planeTrackDeform', 'vector', ['image'], false),
  spec('cornerPin', 'vector', ['image'], false),
  spec('displace', 'vector', ['image'], false),
  spec('idMask', 'vector', ['image'], false),
  spec('cryptomatte', 'vector', ['image'], false),
  spec('doubleEdgeMask', 'vector', ['image'], false),
  spec('boxMask', 'vector', ['image'], false),
  spec('ellipseMask', 'vector', ['image'], false),
  spec('keying', 'vector', ['image'], false),
  spec('keyingScreen', 'vector', ['image'], false),
  spec('colourSpill', 'vector', ['image'], false),
  spec('channelKey', 'vector', ['image'], false),
  spec('chromaKey', 'vector', ['image'], false),
  spec('colourKey', 'vector', ['image'], false),
  spec('differenceKey', 'vector', ['image'], false),
  spec('distanceKey', 'vector', ['image'], false),
  spec('luminanceKey', 'vector', ['image'], false),
  spec('math', 'converter', ['a', 'b']),
  spec('switch', 'converter', ['a', 'b']),
  spec('alphaConvert', 'converter', ['image']),
  spec('colourRamp', 'converter', ['factor']),
  spec('rgbToBw', 'converter', ['image']),
  spec('composite', 'output', ['image']),
  spec('viewer', 'output', ['image']),
  spec('fileOutput', 'output', ['image']),
  spec('splitViewer', 'output', ['a', 'b']),
];

export interface CompositorBuffer {
  width: number;
  height: number;
  /** RGBA float pixels, row-major. */
  data: Float32Array;
}

const makeBuffer = (width: number, height: number, fill = 0): CompositorBuffer => ({
  width,
  height,
  data: new Float32Array(width * height * 4).fill(fill),
});
const cloneBuffer = (buffer: CompositorBuffer): CompositorBuffer => ({
  width: buffer.width,
  height: buffer.height,
  data: new Float32Array(buffer.data),
});
const param = (node: BlenderCompositorNode, name: string, fallback: number): number =>
  typeof node.params[name] === 'number' ? node.params[name] : fallback;

function mapPixels(
  input: CompositorBuffer,
  fn: (
    r: number,
    g: number,
    b: number,
    a: number,
    x: number,
    y: number,
  ) => [number, number, number, number],
): CompositorBuffer {
  const out = makeBuffer(input.width, input.height);
  for (let y = 0; y < input.height; y++) {
    for (let x = 0; x < input.width; x++) {
      const i = (y * input.width + x) * 4;
      const [r, g, b, a] = fn(
        input.data[i]!,
        input.data[i + 1]!,
        input.data[i + 2]!,
        input.data[i + 3]!,
        x,
        y,
      );
      out.data[i] = r;
      out.data[i + 1] = g;
      out.data[i + 2] = b;
      out.data[i + 3] = a;
    }
  }
  return out;
}

function boxBlur(input: CompositorBuffer, radius: number): CompositorBuffer {
  const r = Math.max(0, Math.min(32, Math.round(radius)));
  if (r === 0) return cloneBuffer(input);
  return mapPixels(input, (_r, _g, _b, _a, x, y) => {
    let sr = 0,
      sg = 0,
      sb = 0,
      sa = 0,
      count = 0;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const px = Math.min(input.width - 1, Math.max(0, x + dx));
        const py = Math.min(input.height - 1, Math.max(0, y + dy));
        const i = (py * input.width + px) * 4;
        sr += input.data[i]!;
        sg += input.data[i + 1]!;
        sb += input.data[i + 2]!;
        sa += input.data[i + 3]!;
        count++;
      }
    }
    return [sr / count, sg / count, sb / count, sa / count];
  });
}

function dilateErode(input: CompositorBuffer, distance: number): CompositorBuffer {
  const r = Math.max(0, Math.min(16, Math.round(Math.abs(distance))));
  if (r === 0) return cloneBuffer(input);
  const dilate = distance > 0;
  return mapPixels(input, (_r, _g, _b, _a, x, y) => {
    let best = dilate ? -Infinity : Infinity;
    let pixel: [number, number, number, number] = [0, 0, 0, 0];
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const px = Math.min(input.width - 1, Math.max(0, x + dx));
        const py = Math.min(input.height - 1, Math.max(0, y + dy));
        const i = (py * input.width + px) * 4;
        const alpha = input.data[i + 3]!;
        if (dilate ? alpha > best : alpha < best) {
          best = alpha;
          pixel = [input.data[i]!, input.data[i + 1]!, input.data[i + 2]!, alpha];
        }
      }
    }
    return pixel;
  });
}

function resample(
  input: CompositorBuffer,
  fn: (x: number, y: number) => [number, number],
): CompositorBuffer {
  return mapPixels(input, (_r, _g, _b, _a, x, y) => {
    const [sx, sy] = fn(x, y);
    const px = Math.round(sx);
    const py = Math.round(sy);
    if (px < 0 || py < 0 || px >= input.width || py >= input.height) return [0, 0, 0, 0];
    const i = (py * input.width + px) * 4;
    return [input.data[i]!, input.data[i + 1]!, input.data[i + 2]!, input.data[i + 3]!];
  });
}

function evaluateNode(
  node: BlenderCompositorNode,
  inputs: Map<string, CompositorBuffer>,
  base: CompositorBuffer,
  frame: number,
  warnings: string[],
): CompositorBuffer {
  const first = inputs.get('image') ?? inputs.get('a') ?? inputs.values().next().value ?? base;
  const second = inputs.get('b') ?? inputs.get('foreground') ?? base;
  switch (node.type) {
    case 'renderLayers':
    case 'image':
      return cloneBuffer(base);
    case 'rgb':
      return mapPixels(base, () => [...node.color]);
    case 'value':
    case 'time':
    case 'sceneTime': {
      const value = node.type === 'value' ? param(node, 'value', 0) : frame;
      return mapPixels(base, () => [value, value, value, 1]);
    }
    case 'alphaOver': {
      const background = inputs.get('background') ?? base;
      const foreground = inputs.get('foreground') ?? second;
      const factor = param(node, 'factor', 1);
      return mapPixels(background, (r, g, b, a, x, y) => {
        const i = (y * background.width + x) * 4;
        const fa = Math.min(1, Math.max(0, (foreground.data[i + 3] ?? 0) * factor));
        return [
          (foreground.data[i] ?? 0) * fa + r * (1 - fa),
          (foreground.data[i + 1] ?? 0) * fa + g * (1 - fa),
          (foreground.data[i + 2] ?? 0) * fa + b * (1 - fa),
          fa + a * (1 - fa),
        ];
      });
    }
    case 'mix': {
      const factor = Math.min(1, Math.max(0, param(node, 'factor', 0.5)));
      const a = inputs.get('a') ?? base;
      const b = inputs.get('b') ?? mapPixels(base, () => [...node.color]);
      return mapPixels(a, (r, g, bl, al, x, y) => {
        const i = (y * a.width + x) * 4;
        return [
          r + ((b.data[i] ?? 0) - r) * factor,
          g + ((b.data[i + 1] ?? 0) - g) * factor,
          bl + ((b.data[i + 2] ?? 0) - bl) * factor,
          al + ((b.data[i + 3] ?? 1) - al) * factor,
        ];
      });
    }
    case 'invert':
      return mapPixels(first, (r, g, b, a) => [
        1 - r,
        1 - g,
        1 - b,
        param(node, 'invertAlpha', 0) ? 1 - a : a,
      ]);
    case 'hueSaturationValue': {
      const hue = param(node, 'hue', 0.5) - 0.5;
      const saturation = param(node, 'saturation', 1);
      const value = param(node, 'value', 1);
      const angle = hue * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      return mapPixels(first, (r, g, b, a) => {
        const grey = 0.299 * r + 0.587 * g + 0.114 * b;
        const sr = grey + (r - grey) * saturation;
        const sg = grey + (g - grey) * saturation;
        const sb = grey + (b - grey) * saturation;
        return [
          (sr * (0.299 + 0.701 * cos + 0.168 * sin) +
            sg * (0.587 - 0.587 * cos + 0.33 * sin) +
            sb * (0.114 - 0.114 * cos - 0.5 * sin)) *
            value,
          (sr * (0.299 - 0.299 * cos - 0.328 * sin) +
            sg * (0.587 + 0.413 * cos + 0.035 * sin) +
            sb * (0.114 - 0.114 * cos + 0.292 * sin)) *
            value,
          (sr * (0.299 - 0.3 * cos + 1.25 * sin) +
            sg * (0.587 - 0.588 * cos - 1.05 * sin) +
            sb * (0.114 + 0.886 * cos - 0.203 * sin)) *
            value,
          a,
        ];
      });
    }
    case 'colourBalance':
    case 'colourCorrection': {
      const lift = param(node, 'lift', 0);
      const gamma = Math.max(0.01, param(node, 'gamma', 1));
      const gain = param(node, 'gain', 1);
      const saturation = param(node, 'saturation', 1);
      return mapPixels(first, (r, g, b, a) => {
        const apply = (v: number) => Math.max(0, v * gain + lift) ** (1 / gamma);
        const grey = 0.299 * r + 0.587 * g + 0.114 * b;
        return [
          apply(grey + (r - grey) * saturation),
          apply(grey + (g - grey) * saturation),
          apply(grey + (b - grey) * saturation),
          a,
        ];
      });
    }
    case 'curves': {
      const gamma = Math.max(0.01, param(node, 'gamma', 1));
      const black = param(node, 'black', 0);
      const white = Math.max(black + 0.001, param(node, 'white', 1));
      const apply = (v: number) => Math.min(1, Math.max(0, (v - black) / (white - black))) ** gamma;
      return mapPixels(first, (r, g, b, a) => [apply(r), apply(g), apply(b), a]);
    }
    case 'tonemap': {
      const exposure = param(node, 'exposure', 1);
      const apply = (v: number) => 1 - Math.exp(-Math.max(0, v) * exposure);
      return mapPixels(first, (r, g, b, a) => [apply(r), apply(g), apply(b), a]);
    }
    case 'setAlpha': {
      const alpha = param(node, 'alpha', 1);
      return mapPixels(first, (r, g, b) => [r, g, b, alpha]);
    }
    case 'premultiplyKey':
    case 'alphaConvert': {
      const unpremultiply = param(node, 'unpremultiply', 0) > 0;
      return mapPixels(first, (r, g, b, a) =>
        unpremultiply
          ? [a > 0 ? r / a : 0, a > 0 ? g / a : 0, a > 0 ? b / a : 0, a]
          : [r * a, g * a, b * a, a],
      );
    }
    case 'combineColour':
    case 'combineXyz':
      return mapPixels(base, (_r, _g, _b, _a, x, y) => {
        const pick = (socket: string, fallback: number) => {
          const buffer = inputs.get(socket);
          if (!buffer) return param(node, socket, fallback);
          return buffer.data[(y * buffer.width + x) * 4] ?? fallback;
        };
        return [
          pick('r', pick('x', 0)),
          pick('g', pick('y', 0)),
          pick('b', pick('z', 0)),
          pick('a', 1),
        ];
      });
    case 'separateColour':
    case 'separateXyz': {
      const channel = Math.min(3, Math.max(0, Math.round(param(node, 'channel', 0))));
      return mapPixels(first, (r, g, b, a) => {
        const value = [r, g, b, a][channel] ?? 0;
        return [value, value, value, 1];
      });
    }
    case 'blur':
      return boxBlur(first, param(node, 'radius', 1));
    case 'dilateErode':
      return dilateErode(first, param(node, 'distance', 1));
    case 'pixelate': {
      const size = Math.max(1, Math.round(param(node, 'size', 4)));
      return resample(first, (x, y) => [Math.floor(x / size) * size, Math.floor(y / size) * size]);
    }
    case 'glare': {
      const threshold = param(node, 'threshold', 0.8);
      const strength = param(node, 'strength', 1);
      const glow = boxBlur(
        mapPixels(first, (r, g, b, a) => [
          Math.max(0, r - threshold),
          Math.max(0, g - threshold),
          Math.max(0, b - threshold),
          a,
        ]),
        param(node, 'radius', 2),
      );
      return mapPixels(first, (r, g, b, a, x, y) => {
        const i = (y * first.width + x) * 4;
        return [
          r + (glow.data[i] ?? 0) * strength,
          g + (glow.data[i + 1] ?? 0) * strength,
          b + (glow.data[i + 2] ?? 0) * strength,
          a,
        ];
      });
    }
    case 'translate':
      return resample(first, (x, y) => [x - param(node, 'x', 0), y - param(node, 'y', 0)]);
    case 'scale': {
      const sx = Math.max(0.001, param(node, 'x', 1));
      const sy = Math.max(0.001, param(node, 'y', 1));
      const cx = first.width / 2;
      const cy = first.height / 2;
      return resample(first, (x, y) => [cx + (x - cx) / sx, cy + (y - cy) / sy]);
    }
    case 'rotate':
    case 'transform': {
      const angle = param(node, 'angle', 0);
      const cos = Math.cos(-angle);
      const sin = Math.sin(-angle);
      const cx = first.width / 2;
      const cy = first.height / 2;
      return resample(first, (x, y) => {
        const dx = x - cx - param(node, 'x', 0);
        const dy = y - cy - param(node, 'y', 0);
        return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
      });
    }
    case 'flip': {
      const horizontal = param(node, 'horizontal', 1) > 0;
      const vertical = param(node, 'vertical', 0) > 0;
      return resample(first, (x, y) => [
        horizontal ? first.width - 1 - x : x,
        vertical ? first.height - 1 - y : y,
      ]);
    }
    case 'crop': {
      const minX = param(node, 'minX', 0) * first.width;
      const minY = param(node, 'minY', 0) * first.height;
      const maxX = param(node, 'maxX', 1) * first.width;
      const maxY = param(node, 'maxY', 1) * first.height;
      return mapPixels(first, (r, g, b, a, x, y) =>
        x >= minX && x < maxX && y >= minY && y < maxY ? [r, g, b, a] : [0, 0, 0, 0],
      );
    }
    case 'mapValue':
    case 'mapRange': {
      const fromMin = param(node, 'fromMin', 0);
      const fromMax = param(node, 'fromMax', 1);
      const toMin = param(node, 'toMin', 0);
      const toMax = param(node, 'toMax', 1);
      const apply = (v: number) =>
        toMin + ((v - fromMin) / Math.max(1e-9, fromMax - fromMin)) * (toMax - toMin);
      return mapPixels(first, (r, g, b, a) => [apply(r), apply(g), apply(b), a]);
    }
    case 'normalise':
      return mapPixels(first, (r, g, b, a) => {
        const length = Math.hypot(r, g, b) || 1;
        return [r / length, g / length, b / length, a];
      });
    case 'math': {
      const operation = Math.round(param(node, 'operation', 0));
      const bValue = param(node, 'b', 0);
      const apply = (a: number, b: number) =>
        operation === 1
          ? a - b
          : operation === 2
            ? a * b
            : operation === 3
              ? b === 0
                ? 0
                : a / b
              : operation === 4
                ? Math.min(a, b)
                : operation === 5
                  ? Math.max(a, b)
                  : a + b;
      return mapPixels(first, (r, g, b, a, x, y) => {
        const other = inputs.get('b');
        const i = (y * first.width + x) * 4;
        return [
          apply(r, other ? (other.data[i] ?? bValue) : bValue),
          apply(g, other ? (other.data[i + 1] ?? bValue) : bValue),
          apply(b, other ? (other.data[i + 2] ?? bValue) : bValue),
          a,
        ];
      });
    }
    case 'switch':
      return cloneBuffer(param(node, 'on', 0) > 0 ? second : first);
    case 'colourRamp': {
      const low = param(node, 'low', 0);
      const high = param(node, 'high', 1);
      return mapPixels(first, (r, _g, _b, a) => {
        const t = Math.min(1, Math.max(0, (r - low) / Math.max(1e-9, high - low)));
        return [node.color[0] * t, node.color[1] * t, node.color[2] * t, a];
      });
    }
    case 'rgbToBw':
      return mapPixels(first, (r, g, b, a) => {
        const value = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        return [value, value, value, a];
      });
    case 'composite':
    case 'viewer':
    case 'fileOutput':
      return cloneBuffer(first);
    case 'splitViewer': {
      const a = inputs.get('a') ?? base;
      const b = inputs.get('b') ?? base;
      const split = param(node, 'split', 0.5) * a.width;
      return mapPixels(a, (r, g, bl, al, x, y) => {
        if (x < split) return [r, g, bl, al];
        const i = (y * a.width + x) * 4;
        return [b.data[i] ?? 0, b.data[i + 1] ?? 0, b.data[i + 2] ?? 0, b.data[i + 3] ?? 1];
      });
    }
    default:
      warnings.push(`Compositor node ${node.type} is catalogue-only; passed through unchanged.`);
      return cloneBuffer(first);
  }
}

export interface CompositorEvaluation {
  width: number;
  height: number;
  meanColor: [number, number, number, number];
  minValue: number;
  maxValue: number;
  evaluatedNodes: string[];
  warnings: string[];
  /** Output buffer (not serialised by procedures; summary only). */
  buffer: CompositorBuffer;
}

/** Topological compositor evaluation over a capped RGBA buffer.
 * Cycles are reported and broken, never looped. */
export function evaluateCompositor(
  document: BlenderSceneDocument,
  options: { frame?: number; width?: number; height?: number; input?: CompositorBuffer } = {},
): CompositorEvaluation {
  const settings = normalizeRender(document);
  const width = Math.min(256, Math.max(1, Math.round(options.width ?? 64)));
  const height = Math.min(256, Math.max(1, Math.round(options.height ?? 36)));
  const frame = options.frame ?? settings.output.frameStart;
  const base =
    options.input && options.input.width === width && options.input.height === height
      ? cloneBuffer(options.input)
      : mapPixels(makeBuffer(width, height), (_r, _g, _b, _a, x, y) => [
          width <= 1 ? 0 : x / (width - 1),
          height <= 1 ? 0 : y / (height - 1),
          0.25,
          1,
        ]);
  const warnings: string[] = [];
  if (!settings.compositor.useNodes)
    warnings.push('Compositor useNodes is off; graph still evaluated for preview.');
  const nodes = new Map(settings.compositor.nodes.map((node) => [node.id, node]));
  const outputs = new Map<string, CompositorBuffer>();
  const visiting = new Set<string>();
  const evaluated: string[] = [];
  const evaluate = (nodeId: string): CompositorBuffer => {
    const cached = outputs.get(nodeId);
    if (cached) return cached;
    const node = nodes.get(nodeId);
    if (!node) return base;
    if (visiting.has(nodeId)) {
      warnings.push(`Compositor cycle through ${node.name}; broken with the render input.`);
      return base;
    }
    visiting.add(nodeId);
    const inputs = new Map<string, CompositorBuffer>();
    for (const link of settings.compositor.links.filter((l) => l.toNodeId === nodeId)) {
      inputs.set(link.toSocket, evaluate(link.fromNodeId));
    }
    visiting.delete(nodeId);
    const result = node.mute
      ? cloneBuffer(inputs.values().next().value ?? base)
      : evaluateNode(node, inputs, base, frame, warnings);
    outputs.set(nodeId, result);
    evaluated.push(node.id);
    return result;
  };
  const outputNode =
    settings.compositor.nodes.find((node) => node.type === 'composite') ??
    settings.compositor.nodes.find((node) => node.type === 'viewer') ??
    settings.compositor.nodes[settings.compositor.nodes.length - 1];
  const buffer = outputNode ? evaluate(outputNode.id) : base;
  const sum = [0, 0, 0, 0];
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < buffer.data.length; i++) {
    const value = buffer.data[i]!;
    sum[i % 4] = (sum[i % 4] ?? 0) + value;
    if (i % 4 < 3) {
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  const pixels = Math.max(1, width * height);
  return {
    width,
    height,
    meanColor: sum.map((value) => value / pixels) as [number, number, number, number],
    minValue: Number.isFinite(min) ? min : 0,
    maxValue: Number.isFinite(max) ? max : 0,
    evaluatedNodes: evaluated,
    warnings: [...new Set(warnings)],
    buffer,
  };
}

export interface RenderOperatorOptions {
  name?: string;
  frame?: number;
  viewLayerId?: string;
  pass?: BlenderRenderPass;
  nodeId?: string;
  nodeType?: string;
  linkId?: string;
  fromNodeId?: string;
  fromSocket?: string;
  toNodeId?: string;
  toSocket?: string;
  jobId?: string;
  slotId?: string;
  objectId?: string;
  lightId?: string;
  collectionId?: string;
  amount?: number;
  /** Partial settings patch (deep-merged, then normalised). */
  settings?: Record<string, unknown>;
  viewLayer?: Partial<BlenderViewLayer>;
  node?: Partial<BlenderCompositorNode>;
  segments?: [number, number, number, number][];
  sceneName?: string;
  cameraName?: string;
  notes?: string;
}

const deepMerge = (target: Record<string, unknown>, patch: Record<string, unknown>): void => {
  for (const [key, value] of Object.entries(patch)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const existing = obj(target[key]);
      deepMerge(existing, value as Record<string, unknown>);
      target[key] = existing;
    } else {
      target[key] = value;
    }
  }
};

/** Freestyle SVG from line sets/styles + supplied 2D segments. */
export function freestyleSvg(
  settings: BlenderRenderSettings,
  segments: [number, number, number, number][],
  width = 640,
  height = 360,
): string {
  const style = settings.freestyle.lineStyles[0];
  const color = style
    ? `rgb(${style.color.map((c) => Math.round(c * 255)).join(',')})`
    : 'rgb(0,0,0)';
  const paths = segments
    .slice(0, 10000)
    .map(([x1, y1, x2, y2]) => `<path d="M ${x1} ${y1} L ${x2} ${y2}"/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><g fill="none" stroke="${color}" stroke-opacity="${style?.alpha ?? 1}" stroke-width="${style?.thickness ?? 1}">${paths}</g></svg>`;
}

export interface RenderOperatorResult {
  message: string;
  plan: RenderPlan;
  evaluation: Omit<CompositorEvaluation, 'buffer'> | null;
  svg: string | null;
  stamp: string | null;
}

export function applyRenderOperator(
  document: BlenderSceneDocument,
  operator: RenderOperator,
  options: RenderOperatorOptions = {},
): RenderOperatorResult {
  const settings = normalizeRender(document);
  let message: string = operator;
  let svg: string | null = null;
  let stamp: string | null = null;
  const layer = () =>
    settings.viewLayers.find((candidate) => candidate.id === options.viewLayerId) ??
    settings.viewLayers.find((candidate) => candidate.id === settings.activeViewLayerId) ??
    settings.viewLayers[0]!;
  switch (operator) {
    case 'updateSettings': {
      if (options.settings) {
        const merged = structuredClone(settings) as unknown as Record<string, unknown>;
        deepMerge(merged, options.settings);
        document.render = merged as unknown as BlenderRenderSettings;
        normalizeRender(document);
      }
      message = `Render settings updated (${document.render?.engine})`;
      break;
    }
    case 'addViewLayer': {
      const created: BlenderViewLayer = {
        id: newId('view-layer'),
        name: options.name ?? `ViewLayer ${settings.viewLayers.length + 1}`,
        useForRendering: true,
        passes: ['combined'],
        aovs: [],
        overrideMaterialId: '',
        excludeCollectionIds: [],
      };
      settings.viewLayers.push(created);
      settings.activeViewLayerId = created.id;
      message = `Added view layer ${created.name}`;
      break;
    }
    case 'updateViewLayer': {
      Object.assign(layer(), options.viewLayer ?? {});
      if (options.name) layer().name = options.name;
      message = `Updated view layer ${layer().name}`;
      break;
    }
    case 'deleteViewLayer': {
      if (settings.viewLayers.length <= 1) throw new Error('Cannot delete the last view layer');
      settings.viewLayers = settings.viewLayers.filter((candidate) => candidate.id !== layer().id);
      settings.activeViewLayerId = settings.viewLayers[0]!.id;
      message = 'Deleted view layer';
      break;
    }
    case 'togglePass': {
      const pass = options.pass ?? 'combined';
      const target = layer();
      target.passes = target.passes.includes(pass)
        ? target.passes.filter((candidate) => candidate !== pass)
        : [...target.passes, pass];
      if (target.passes.length === 0) target.passes = ['combined'];
      message = `${pass} pass ${target.passes.includes(pass) ? 'enabled' : 'disabled'} on ${target.name}`;
      break;
    }
    case 'addAov': {
      layer().aovs.push({ name: options.name ?? `AOV ${layer().aovs.length + 1}`, type: 'colour' });
      message = `Added AOV to ${layer().name}`;
      break;
    }
    case 'removeAov': {
      layer().aovs = layer().aovs.filter((aov) => aov.name !== options.name);
      message = `Removed AOV from ${layer().name}`;
      break;
    }
    case 'addCompositorNode': {
      const type = options.nodeType ?? 'invert';
      if (!COMPOSITOR_CATALOGUE.some((entry) => entry.type === type)) {
        throw new Error(`Unknown compositor node type ${type}`);
      }
      const node: BlenderCompositorNode = {
        id: newId('node'),
        type,
        name: options.name ?? type,
        position: [settings.compositor.nodes.length * 220, 0],
        mute: false,
        params: {},
        color: [0.5, 0.5, 0.5, 1],
        text: '',
      };
      settings.compositor.nodes.push(node);
      message = `Added compositor node ${type} (${node.id})`;
      break;
    }
    case 'removeCompositorNode': {
      settings.compositor.nodes = settings.compositor.nodes.filter(
        (node) => node.id !== options.nodeId,
      );
      settings.compositor.links = settings.compositor.links.filter(
        (link) => link.fromNodeId !== options.nodeId && link.toNodeId !== options.nodeId,
      );
      message = 'Removed compositor node';
      break;
    }
    case 'updateCompositorNode': {
      const node = settings.compositor.nodes.find((candidate) => candidate.id === options.nodeId);
      if (!node) throw new Error(`Compositor node ${options.nodeId} not found`);
      Object.assign(node, options.node ?? {});
      message = `Updated compositor node ${node.name}`;
      break;
    }
    case 'linkCompositor': {
      const from = settings.compositor.nodes.find((node) => node.id === options.fromNodeId);
      const to = settings.compositor.nodes.find((node) => node.id === options.toNodeId);
      if (!from || !to) throw new Error('Compositor link endpoints not found');
      if (from.id === to.id) throw new Error('Compositor node cannot link to itself');
      const toSocket = options.toSocket ?? 'image';
      settings.compositor.links = settings.compositor.links.filter(
        (link) => !(link.toNodeId === to.id && link.toSocket === toSocket),
      );
      settings.compositor.links.push({
        id: newId('link'),
        fromNodeId: from.id,
        fromSocket: options.fromSocket ?? 'image',
        toNodeId: to.id,
        toSocket,
      });
      message = `Linked ${from.name} to ${to.name}`;
      break;
    }
    case 'unlinkCompositor': {
      settings.compositor.links = settings.compositor.links.filter(
        (link) => link.id !== options.linkId,
      );
      message = 'Removed compositor link';
      break;
    }
    case 'addLineSet': {
      settings.freestyle.enabled = true;
      settings.freestyle.lineSets.push({
        id: newId('line-set'),
        name: options.name ?? `LineSet ${settings.freestyle.lineSets.length + 1}`,
        collectionId: options.collectionId ?? '',
        silhouette: true,
        crease: true,
        border: true,
      });
      message = 'Added freestyle line set';
      break;
    }
    case 'addLineStyle': {
      settings.freestyle.lineStyles.push({
        id: newId('line-style'),
        name: options.name ?? `LineStyle ${settings.freestyle.lineStyles.length + 1}`,
        color: [0, 0, 0],
        alpha: 1,
        thickness: options.amount ?? 1,
        chaining: true,
        splitting: false,
      });
      message = 'Added freestyle line style';
      break;
    }
    case 'toggleLightLink': {
      const lightId = options.lightId ?? '';
      const collectionId = options.collectionId ?? '';
      if (!lightId || !collectionId) throw new Error('lightId and collectionId are required');
      let link = settings.lightLinking.find((candidate) => candidate.lightId === lightId);
      if (!link) {
        link = {
          lightId,
          includeCollectionIds: [],
          excludeCollectionIds: [],
          shadowCollectionIds: [],
        };
        settings.lightLinking.push(link);
      }
      link.includeCollectionIds = link.includeCollectionIds.includes(collectionId)
        ? link.includeCollectionIds.filter((id) => id !== collectionId)
        : [...link.includeCollectionIds, collectionId];
      message = `Light linking updated for ${lightId}`;
      break;
    }
    case 'toggleShadowCatcher':
    case 'toggleHoldout': {
      const objectId = options.objectId ?? '';
      if (!objectId) throw new Error('objectId is required');
      const list =
        operator === 'toggleShadowCatcher'
          ? settings.shadowCatcherObjectIds
          : settings.holdoutObjectIds;
      const next = list.includes(objectId)
        ? list.filter((id) => id !== objectId)
        : [...list, objectId];
      if (operator === 'toggleShadowCatcher') settings.shadowCatcherObjectIds = next;
      else settings.holdoutObjectIds = next;
      message = `${operator === 'toggleShadowCatcher' ? 'Shadow catcher' : 'Holdout'} toggled for ${objectId}`;
      break;
    }
    case 'queueJob': {
      const plan = renderPlan(document, options.frame ?? settings.output.frameStart);
      const job = {
        id: newId('job'),
        name: options.name ?? `Render ${settings.output.frameStart}-${settings.output.frameEnd}`,
        frameStart: settings.output.frameStart,
        frameEnd: settings.output.frameEnd,
        frameStep: settings.output.frameStep,
        priority: settings.performance.queuePriority,
        status: 'queued' as const,
        tilesDone: 0,
        tilesTotal: plan.tilesPerFrame,
        framesDone: 0,
      };
      settings.jobs.push(job);
      settings.jobs.sort((a, b) => b.priority - a.priority);
      message = `Queued render job ${job.name} (${plan.frameCount} frames, ${plan.tilesPerFrame} tiles/frame)`;
      break;
    }
    case 'advanceJob': {
      const job =
        settings.jobs.find((candidate) => candidate.id === options.jobId) ??
        settings.jobs.find(
          (candidate) => candidate.status === 'queued' || candidate.status === 'running',
        );
      if (!job) throw new Error('No queued or running render job');
      job.status = 'running';
      const frameCount = Math.floor((job.frameEnd - job.frameStart) / job.frameStep) + 1;
      job.tilesDone += Math.max(1, Math.round(options.amount ?? job.tilesTotal));
      while (job.tilesDone >= job.tilesTotal && job.framesDone < frameCount) {
        job.tilesDone -= job.tilesTotal;
        job.framesDone++;
      }
      if (job.framesDone >= frameCount) {
        job.status = 'done';
        job.tilesDone = job.tilesTotal;
        message = `Render job ${job.name} done (${frameCount} frames)`;
      } else {
        message = `Render job ${job.name}: frame ${job.framesDone + 1}/${frameCount}, tile ${job.tilesDone}/${job.tilesTotal}`;
      }
      break;
    }
    case 'cancelJob': {
      const job =
        settings.jobs.find((candidate) => candidate.id === options.jobId) ?? settings.jobs[0];
      if (!job) throw new Error('No render job to cancel');
      job.status = 'cancelled';
      message = `Cancelled render job ${job.name} at frame ${job.framesDone + 1}`;
      break;
    }
    case 'resumeJob': {
      const job =
        settings.jobs.find((candidate) => candidate.id === options.jobId) ??
        settings.jobs.find((candidate) => candidate.status === 'cancelled');
      if (!job) throw new Error('No cancelled render job to resume');
      job.status = 'queued';
      message = `Resumed render job ${job.name} from frame ${job.framesDone + 1}`;
      break;
    }
    case 'addSlot': {
      const evaluation = evaluateCompositor(document, { frame: options.frame });
      const plan = renderPlan(document, options.frame);
      const slot = {
        id: newId('slot'),
        name: options.name ?? `Slot ${settings.slots.length + 1}`,
        frame: options.frame ?? settings.output.frameStart,
        engine: settings.engine,
        width: plan.width,
        height: plan.height,
        stamp: metadataStamp(
          settings,
          options.frame ?? settings.output.frameStart,
          options.sceneName ?? 'Scene',
          options.cameraName ?? 'Camera',
          options.notes ?? '',
          new Date(),
        ),
        meanColor: evaluation.meanColor,
      };
      settings.slots.push(slot);
      settings.activeSlotId = slot.id;
      stamp = slot.stamp;
      message = `Stored render slot ${slot.name}`;
      break;
    }
    case 'deleteSlot': {
      settings.slots = settings.slots.filter((slot) => slot.id !== options.slotId);
      message = 'Deleted render slot';
      break;
    }
    case 'freestyleSvg': {
      svg = freestyleSvg(settings, options.segments ?? []);
      message = `Freestyle SVG exported (${(options.segments ?? []).length} segments)`;
      break;
    }
    case 'metadataStamp': {
      stamp = metadataStamp(
        settings,
        options.frame ?? settings.output.frameStart,
        options.sceneName ?? 'Scene',
        options.cameraName ?? 'Camera',
        options.notes ?? '',
        new Date(),
      );
      message = 'Metadata stamp generated';
      break;
    }
  }
  normalizeRender(document);
  const evaluation = evaluateCompositor(document, { frame: options.frame });
  const { buffer: _buffer, ...summary } = evaluation;
  return {
    message,
    plan: renderPlan(document, options.frame),
    evaluation: summary,
    svg,
    stamp,
  };
}
