import type {
  BlenderDriverType,
  BlenderFCurve,
  BlenderNlaBlend,
  BlenderNlaExtrapolation,
} from './geometry-types';
import type { Vec3 } from './object-types';

export interface BlenderAction {
  id: string;
  name: string;
  fakeUser: boolean;
  stashed: boolean;
  slot: string;
  curves: BlenderFCurve[];
}
export interface BlenderDriverVariable {
  name: string;
  type:
    | 'singleProperty'
    | 'transformChannel'
    | 'rotationalDifference'
    | 'distance'
    | 'contextProperty';
  objectId?: string | undefined;
  dataPath: string;
  arrayIndex: number;
  targetObjectId?: string | undefined;
}
export interface BlenderDriver {
  id: string;
  dataPath: string;
  arrayIndex: number;
  type: BlenderDriverType;
  expression: string;
  variables: BlenderDriverVariable[];
  mute: boolean;
}
export interface BlenderNlaStrip {
  id: string;
  name: string;
  actionId: string;
  start: number;
  end: number;
  actionStart: number;
  actionEnd: number;
  blend: BlenderNlaBlend;
  influence: number;
  extrapolation: BlenderNlaExtrapolation;
  repeat: number;
  scale: number;
  reverse: boolean;
  mute: boolean;
  meta: boolean;
}
export interface BlenderNlaTrack {
  id: string;
  name: string;
  mute: boolean;
  solo: boolean;
  lock: boolean;
  strips: BlenderNlaStrip[];
}
export interface BlenderMarker {
  id: string;
  name: string;
  frame: number;
  cameraObjectId?: string | undefined;
}
export interface BlenderShapeKey {
  id: string;
  name: string;
  objectId: string;
  value: number;
  mute: boolean;
  pin: boolean;
  relative: boolean;
  /** Per-vertex offsets; empty = basis/placeholder. */
  offsets: Vec3[];
}
export interface BlenderKeyingSet {
  id: string;
  name: string;
  paths: string[];
}
export interface BlenderAnimationData {
  frameStart: number;
  frameEnd: number;
  frameStep: number;
  fps: number;
  previewStart: number;
  previewEnd: number;
  usePreviewRange: boolean;
  timeRemapOld: number;
  timeRemapNew: number;
  autoKey: boolean;
  autoKeyMode: 'addReplace' | 'replace';
  autoKeyOnlyActiveSet: boolean;
  activeKeyingSetId: string;
  activeActionId?: string | undefined;
  actions: BlenderAction[];
  drivers: BlenderDriver[];
  nlaTracks: BlenderNlaTrack[];
  markers: BlenderMarker[];
  shapeKeys: BlenderShapeKey[];
  keyingSets: BlenderKeyingSet[];
}

export type BlenderGreasePencilPreset = 'blank' | 'stroke' | 'monkey' | 'lineArt';
export type BlenderGreasePencilBlend =
  'regular' | 'hardLight' | 'add' | 'subtract' | 'multiply' | 'divide';
export type BlenderGreasePencilKeyframeType =
  'keyframe' | 'breakdown' | 'extreme' | 'jitter' | 'movingHold';
export type BlenderGreasePencilModifierType =
  | 'array'
  | 'build'
  | 'colour'
  | 'dash'
  | 'envelope'
  | 'hook'
  | 'lattice'
  | 'length'
  | 'lineArt'
  | 'mirror'
  | 'multiply'
  | 'noise'
  | 'offset'
  | 'opacity'
  | 'outline'
  | 'simplify'
  | 'smooth'
  | 'subdivision'
  | 'textureMapping'
  | 'thickness'
  | 'timeOffset'
  | 'tint'
  | 'weightAngle'
  | 'weightProximity';
export type BlenderGreasePencilEffectType =
  'blur' | 'flip' | 'glow' | 'pixelate' | 'rim' | 'shadow' | 'swirl' | 'wave';

export interface BlenderGreasePencilPoint {
  position: Vec3;
  radius: number;
  opacity: number;
  rotation: number;
  uv: [number, number];
  /** RGBA 0..1 vertex colour. */
  color: [number, number, number, number];
  weight: number;
}
export type BlenderGreasePencilTexturePattern = 'checker' | 'dots' | 'stripes' | 'noise';
export type BlenderGreasePencilTexturePlacement = 'stroke' | 'world';
/** Texture-brush placement persisted on the stroke: pattern sampled
 * at evaluation over each point's UV (arc length for `stroke`
 * placement, XY for `world`), scaled/rotated/offset, blended by
 * strength and capped by opacity. */
export interface BlenderGreasePencilStrokeTexture {
  pattern: BlenderGreasePencilTexturePattern;
  placement: BlenderGreasePencilTexturePlacement;
  scale: number;
  rotation: number;
  offset: [number, number];
  opacity: number;
  strength: number;
}
export interface BlenderGreasePencilStroke {
  id: string;
  materialId: string;
  cyclic: boolean;
  capStart: 'round' | 'flat';
  capEnd: 'round' | 'flat';
  selected: boolean;
  fill: boolean;
  texture?: BlenderGreasePencilStrokeTexture | undefined;
  points: BlenderGreasePencilPoint[];
}
export interface BlenderGreasePencilKeyframe {
  frame: number;
  type: BlenderGreasePencilKeyframeType;
  blank: boolean;
  selected: boolean;
  strokes: BlenderGreasePencilStroke[];
}
export interface BlenderGreasePencilLayer {
  id: string;
  name: string;
  hide: boolean;
  lock: boolean;
  opacity: number;
  blendMode: BlenderGreasePencilBlend;
  maskLayerIds: string[];
  invertMask: boolean;
  parentObjectId?: string | undefined;
  parentBone: string;
  useInViewLayer: boolean;
  onionSkinning: boolean;
  keyframes: BlenderGreasePencilKeyframe[];
}
export interface BlenderGreasePencilMaterial {
  id: string;
  name: string;
  showStroke: boolean;
  strokeColor: [number, number, number, number];
  strokeStyle: 'solid' | 'texture' | 'dots' | 'dashes';
  showFill: boolean;
  fillColor: [number, number, number, number];
  fillStyle: 'solid' | 'gradient' | 'texture' | 'hatch';
  holdout: boolean;
  selfOverlap: boolean;
}
export interface BlenderGreasePencilModifier {
  id: string;
  type: BlenderGreasePencilModifierType;
  name: string;
  mute: boolean;
  /** Empty = all layers. */
  layerId: string;
  params: number[];
}
export interface BlenderGreasePencilEffect {
  id: string;
  type: BlenderGreasePencilEffectType;
  name: string;
  mute: boolean;
  params: number[];
}
export interface BlenderGreasePencil {
  id: string;
  name: string;
  activeLayerId?: string | undefined;
  activeMaterialId?: string | undefined;
  drawSettings: {
    placement: 'view' | 'cursor' | 'surface' | 'origin';
    depthOrder: '3d' | '2d';
    alignToView: boolean;
    addCaps: boolean;
    autoMerge: boolean;
    pinMaterial: boolean;
    interpolate: boolean;
  };
  onionSkinning: {
    enabled: boolean;
    before: number;
    after: number;
    opacity: number;
    beforeColor: [number, number, number];
    afterColor: [number, number, number];
    ghostTypes: BlenderGreasePencilKeyframeType[];
  };
  layers: BlenderGreasePencilLayer[];
  materials: BlenderGreasePencilMaterial[];
  modifiers: BlenderGreasePencilModifier[];
  effects: BlenderGreasePencilEffect[];
}

/** Rendering & Compositor (slice 33, §15): engine/output/colour/
 * film settings, view layers + passes, freestyle, light linking,
 * render slots/jobs and the compositor node graph. Engine in
 * rendering.ts. */
export type BlenderRenderEngine = 'eevee' | 'cycles' | 'workbench';
export type BlenderViewTransform =
  'agx' | 'filmic' | 'standard' | 'pbrNeutral' | 'raw' | 'falseColour';
export type BlenderRenderFormat =
  | 'png'
  | 'jpeg'
  | 'tiff'
  | 'openExr'
  | 'openExrMultilayer'
  | 'dpx'
  | 'cineon'
  | 'hdr'
  | 'webp'
  | 'bmp'
  | 'tga'
  | 'ffmpeg';
export type BlenderRenderPass =
  | 'combined'
  | 'z'
  | 'mist'
  | 'normal'
  | 'vector'
  | 'uv'
  | 'diffuseDirect'
  | 'diffuseIndirect'
  | 'diffuseColour'
  | 'glossyDirect'
  | 'glossyIndirect'
  | 'glossyColour'
  | 'transmissionDirect'
  | 'transmissionIndirect'
  | 'transmissionColour'
  | 'volumeDirect'
  | 'volumeIndirect'
  | 'emission'
  | 'environment'
  | 'shadow'
  | 'ao'
  | 'cryptomatteObject'
  | 'cryptomatteMaterial'
  | 'cryptomatteAsset'
  | 'denoisingData';
export interface BlenderViewLayer {
  id: string;
  name: string;
  useForRendering: boolean;
  passes: BlenderRenderPass[];
  aovs: { name: string; type: 'colour' | 'value' }[];
  overrideMaterialId: string;
  excludeCollectionIds: string[];
}
export interface BlenderCompositorNode {
  id: string;
  type: string;
  name: string;
  position: [number, number];
  mute: boolean;
  /** Numeric parameters by name (catalogue defaults fill gaps). */
  params: Record<string, number>;
  /** Colour parameter RGBA 0..1 (RGB node, mix tint). */
  color: [number, number, number, number];
  text: string;
}
export interface BlenderCompositorLink {
  id: string;
  fromNodeId: string;
  fromSocket: string;
  toNodeId: string;
  toSocket: string;
}
export interface BlenderRenderJob {
  id: string;
  name: string;
  frameStart: number;
  frameEnd: number;
  frameStep: number;
  priority: number;
  status: 'queued' | 'running' | 'done' | 'cancelled' | 'failed';
  /** Tiles completed / total for the current frame. */
  tilesDone: number;
  tilesTotal: number;
  framesDone: number;
}
export interface BlenderRenderSlot {
  id: string;
  name: string;
  frame: number;
  engine: BlenderRenderEngine;
  width: number;
  height: number;
  stamp: string;
  meanColor: [number, number, number, number];
}
export interface BlenderRenderSettings {
  engine: BlenderRenderEngine;
  eevee: {
    shadowCubeSize: number;
    shadowCascadeSize: number;
    softShadows: boolean;
    lightBleedBias: number;
    ambientOcclusion: boolean;
    bloom: boolean;
    depthOfField: boolean;
    motionBlur: boolean;
    screenSpaceRefraction: boolean;
    screenSpaceReflection: boolean;
    volumetrics: boolean;
    hair: boolean;
    overscanPercent: number;
  };
  cycles: {
    device: 'cpu' | 'gpu';
    samples: number;
    adaptiveSampling: boolean;
    noiseThreshold: number;
    minSamples: number;
    timeLimitSeconds: number;
    seed: number;
    animatedSeed: boolean;
    maxBounces: number;
    diffuseBounces: number;
    glossyBounces: number;
    transmissionBounces: number;
    volumeBounces: number;
    transparentBounces: number;
    clampDirect: number;
    clampIndirect: number;
    causticsReflective: boolean;
    causticsRefractive: boolean;
    filterGlossy: number;
    multipleImportanceSampling: boolean;
    lightPortals: boolean;
    pathGuiding: boolean;
    denoiseViewport: boolean;
    denoiseRender: boolean;
    denoisePrefilter: 'none' | 'fast' | 'accurate';
    denoisePasses: 'rgb' | 'rgbAlbedo' | 'rgbAlbedoNormal';
  };
  workbench: {
    lighting: 'studio' | 'matcap' | 'flat';
    matcap: string;
    colourMode: 'material' | 'object' | 'vertex' | 'single' | 'random' | 'texture';
    cavity: boolean;
    shadow: boolean;
    antiAliasing: 'taa' | 'fxaa' | 'off';
    outline: boolean;
  };
  output: {
    width: number;
    height: number;
    percentage: number;
    aspectX: number;
    aspectY: number;
    border: { enabled: boolean; minX: number; minY: number; maxX: number; maxY: number };
    cropToBorder: boolean;
    frameStart: number;
    frameEnd: number;
    frameStep: number;
    frameMapOld: number;
    frameMapNew: number;
    pathPattern: string;
    format: BlenderRenderFormat;
    colourDepth: 8 | 16 | 32;
    compression: number;
    ffmpegContainer: 'mp4' | 'mkv' | 'webm' | 'mov';
    ffmpegCodec: 'h264' | 'h265' | 'vp9' | 'av1';
    rateControl: 'constantBitrate' | 'variableBitrate' | 'lossless';
    audioCodec: 'aac' | 'mp3' | 'opus' | 'none';
    metadata: boolean;
  };
  colourManagement: {
    displayDevice: string;
    viewTransform: BlenderViewTransform;
    look:
      | 'none'
      | 'veryLowContrast'
      | 'lowContrast'
      | 'mediumContrast'
      | 'highContrast'
      | 'veryHighContrast';
    exposure: number;
    gamma: number;
    sequencerColourSpace: string;
    ocioConfigPath: string;
  };
  film: {
    transparent: boolean;
    exposure: number;
    pixelFilter: 'blackmanHarris' | 'gaussian' | 'box';
    pixelFilterWidth: number;
    overscanPercent: number;
    motionBlurShutter: number;
    rollingShutter: 'none' | 'topToBottom';
  };
  performance: {
    tileSize: number;
    persistentData: boolean;
    simplifySubdiv: number;
    simplifyTextureLimit: number;
    simplifyChildParticles: number;
    memoryLimitMb: number;
    queuePriority: number;
  };
  freestyle: {
    enabled: boolean;
    lineSets: {
      id: string;
      name: string;
      collectionId: string;
      silhouette: boolean;
      crease: boolean;
      border: boolean;
    }[];
    lineStyles: {
      id: string;
      name: string;
      color: [number, number, number];
      alpha: number;
      thickness: number;
      chaining: boolean;
      splitting: boolean;
    }[];
  };
  lightLinking: {
    lightId: string;
    includeCollectionIds: string[];
    excludeCollectionIds: string[];
    shadowCollectionIds: string[];
  }[];
  shadowCatcherObjectIds: string[];
  holdoutObjectIds: string[];
  lightGroups: { id: string; name: string; objectIds: string[] }[];
  stereoscopy: {
    enabled: boolean;
    mode: 'sideBySide' | 'anaglyph' | 'spherical';
    convergenceDistance: number;
    interocularDistance: number;
  };
  camera: {
    panoramic: 'none' | 'equirectangular' | 'fisheye' | 'mirrorBall';
    depthOfField: boolean;
    fStop: number;
    focusDistance: number;
    apertureBlades: number;
    apertureRotation: number;
    apertureRatio: number;
    shiftX: number;
    shiftY: number;
    sensorFit: 'horizontal' | 'vertical' | 'auto';
  };
  volumetrics: {
    stepRate: number;
    maxSteps: number;
    volumeShadows: boolean;
    eeveeTileSize: number;
    eeveeSamples: number;
  };
  hair: { subdivisions: number; shape: 'ribbon' | '3d'; rootRadius: number; tipRadius: number };
  subsurface: {
    method: 'randomWalk' | 'randomWalkSkin' | 'christensenBurley';
    anisotropy: number;
    ior: number;
  };
  caustics: { reflective: boolean; refractive: boolean; mneeShadow: boolean };
  sound: {
    device: string;
    mixdownFormat: 'wav' | 'mp3' | 'ogg' | 'flac';
    sync: boolean;
    doppler: boolean;
  };
  viewLayers: BlenderViewLayer[];
  activeViewLayerId: string;
  slots: BlenderRenderSlot[];
  activeSlotId: string;
  jobs: BlenderRenderJob[];
  compositor: {
    useNodes: boolean;
    backdrop: boolean;
    realtimePreview: boolean;
    nodes: BlenderCompositorNode[];
    links: BlenderCompositorLink[];
  };
}

/** Video Sequencer (slice 34, §16): timeline, strips, markers,
 * preview/scopes settings. Engine in sequencer.ts. */
export type BlenderStripType =
  | 'movie'
  | 'image'
  | 'imageSequence'
  | 'sound'
  | 'scene'
  | 'mask'
  | 'meta'
  | 'adjustment'
  | 'text'
  | 'colour'
  | 'effect';
export type BlenderEffectType =
  | 'crossfade'
  | 'gammaCross'
  | 'wipe'
  | 'glow'
  | 'transform'
  | 'speedControl'
  | 'multicam'
  | 'gaussianBlur'
  | 'colour'
  | 'adjustment';
export type BlenderStripBlend =
  'replace' | 'alphaOver' | 'alphaUnder' | 'add' | 'subtract' | 'multiply' | 'screen';
export type BlenderModifierType =
  | 'colourBalance'
  | 'curves'
  | 'hueCorrect'
  | 'brightContrast'
  | 'mask'
  | 'whiteBalance'
  | 'tonemap'
  | 'sequencerTonemap';
export interface BlenderStripModifier {
  id: string;
  type: BlenderModifierType;
  enabled: boolean;
  /** Numeric parameters by name (engine defaults fill gaps). */
  params: Record<string, number>;
  maskStripId: string;
}
export interface BlenderSequencerStrip {
  id: string;
  name: string;
  type: BlenderStripType;
  channel: number;
  startFrame: number;
  durationFrames: number;
  sourceStartFrame: number;
  sourceDurationFrames: number;
  /** Source reference: file path, scene name, mask name or camera. */
  source: string;
  color: [number, number, number, number];
  colourTag: string;
  locked: boolean;
  muted: boolean;
  selected: boolean;
  speed: number;
  reverse: boolean;
  freezeFrame: number;
  retimingKeys: { frame: number; sourceFrame: number }[];
  blendMode: BlenderStripBlend;
  alpha: number;
  fadeInFrames: number;
  fadeOutFrames: number;
  crop: { left: number; right: number; top: number; bottom: number };
  transform: { x: number; y: number; scaleX: number; scaleY: number; rotation: number };
  proxy: { enabled: boolean; sizePercent: number; buildOnLoad: boolean };
  cache: { raw: boolean; prefetchFrames: number };
  colourSpace: string;
  deinterlace: boolean;
  premultiply: boolean;
  modifiers: BlenderStripModifier[];
  sound: {
    volume: number;
    pan: number;
    pitch: number;
    waveformPeaks: number[];
    volumeKeys: { frame: number; value: number }[];
    panKeys: { frame: number; value: number }[];
  };
  text: {
    body: string;
    font: string;
    size: number;
    color: [number, number, number, number];
    alignment: 'left' | 'center' | 'right';
    boxWidth: number;
    shadow: boolean;
    outline: boolean;
    wrap: boolean;
  };
  scene: { camera: string; timeMode: 'sequencer' | 'scene'; renderOverride: string };
  effect: { type: BlenderEffectType; inputStripIds: string[]; params: Record<string, number> };
  metaChildIds: string[];
}
