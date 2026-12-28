/** Part 1 of 4 — split from ../rendering.ts; entry re-exports all parts. */
import type { BlenderRenderSettings } from '../scene-types';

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

export const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
};
export const int = (value: unknown, min: number, max: number, fallback: number): number =>
  Math.round(clamp(value, min, max, fallback));
export const bool = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;
export const str = (value: unknown, fallback: string, max = 500): string =>
  typeof value === 'string' && value.length > 0 ? value.slice(0, max) : fallback;
export const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
export const obj = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
export const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
export const strList = (value: unknown, max = 512): string[] =>
  [
    ...new Set(
      arr(value)
        .filter((v): v is string => typeof v === 'string')
        .map((v) => v.slice(0, 100)),
    ),
  ].slice(0, max);
export const rgba = (value: unknown, fallback: [number, number, number, number]) => {
  const a = arr(value);
  return [0, 1, 2, 3].map((i) => clamp(a[i], 0, 1, fallback[i] ?? 0)) as [
    number,
    number,
    number,
    number,
  ];
};

export let counter = 0;
export const newId = (prefix: string): string =>
  `${prefix}-${Date.now().toString(36)}-${counter++}`;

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
export const normalizedSettings = new WeakSet<object>();
