/** Part 4 of 4 — split from ../scene-types.ts; entry re-exports all parts. */
import type {
  BlenderImage,
  BlenderMaterial,
  BlenderNodeGroup,
  BlenderTransform,
  BlenderWorld,
} from './part-01';
import type {
  BlenderArmature,
  BlenderAsset,
  BlenderGeometryNodeGroup,
  BlenderObject,
  BlenderParticleSystem,
  BlenderPhysicsWorld,
} from './part-02';
import type {
  BlenderAnimationData,
  BlenderGreasePencil,
  BlenderRenderSettings,
  BlenderSequencerStrip,
} from './part-03';

export interface BlenderSequencer {
  fps: number;
  frameStart: number;
  frameEnd: number;
  currentFrame: number;
  previewRange: { enabled: boolean; start: number; end: number };
  channelCount: number;
  activeStripId: string;
  selectionMode: 'single' | 'box' | 'channel';
  snap: { toStrips: boolean; toMarkers: boolean; toCurrentFrame: boolean; thresholdFrames: number };
  preview: {
    scopes: ('histogram' | 'waveform' | 'vectorscope' | 'luma')[];
    safeAreas: boolean;
    metadata: boolean;
    proxySizePercent: number;
    cacheDisplay: boolean;
  };
  markers: { id: string; name: string; frame: number; camera: string }[];
  strips: BlenderSequencerStrip[];
  clipboard: BlenderSequencerStrip[];
}

/** Motion Tracking & Masking (slice 35, §17). Engine in tracking.ts. */
export type BlenderMotionModel =
  'translation' | 'translationRotation' | 'translationScale' | 'affine' | 'perspective';
export interface BlenderTrackMarker {
  frame: number;
  x: number;
  y: number;
  keyframed: boolean;
  error: number;
}
export interface BlenderTrack {
  id: string;
  name: string;
  markers: BlenderTrackMarker[];
  patternSize: number;
  searchSize: number;
  motionModel: BlenderMotionModel;
  matching: 'sad' | 'ncc';
  channels: 'rgb' | 'grayscale';
  normalize: boolean;
  useMask: boolean;
  weight: number;
  parentObject: string;
  selected: boolean;
}
export interface BlenderMaskPoint {
  x: number;
  y: number;
  featherX: number;
  featherY: number;
  parentTrackId: string;
}
export interface BlenderMaskLayer {
  id: string;
  name: string;
  blend: 'merge' | 'add' | 'subtract' | 'multiply';
  opacity: number;
  invert: boolean;
  points: BlenderMaskPoint[];
  keyframes: { frame: number; points: BlenderMaskPoint[] }[];
}
export interface BlenderTracking {
  clip: {
    source: string;
    frameStart: number;
    frameEnd: number;
    startFrame: number;
    offset: number;
    proxyEnabled: boolean;
    proxySizePercent: number;
    timecode: string;
    displayAspect: number;
    scopes: boolean;
    metadata: boolean;
    annotations: string[];
  };
  tracks: BlenderTrack[];
  activeTrackId: string;
  solve: {
    focalLength: number;
    principalPoint: [number, number];
    distortion: { k1: number; k2: number; k3: number; p1: number; p2: number };
    keyframeA: number;
    keyframeB: number;
    tripod: boolean;
    refineFocal: boolean;
    refinePrincipalPoint: boolean;
    refineDistortion: boolean;
    error: number;
  };
  sceneSetup: {
    originTrackId: string;
    floorTrackIds: string[];
    xAxisTrackId: string;
    yAxisTrackId: string;
    scaleDistance: number;
    cameraName: string;
  };
  stabilization: {
    translationTrackId: string;
    rotationTrackId: string;
    scaleTrackId: string;
    anchorFrame: number;
    autoscale: boolean;
    influence: number;
  };
  masks: { id: string; name: string; layers: BlenderMaskLayer[] }[];
}

/** Scripting & add-ons (slice 36, §18). Engine in scripting.ts +
 * scripting-interpreter.ts; scripts run server-side in a sandboxed
 * Python-subset interpreter against a `bpy` facade. */
export type BlenderScriptValue =
  string | number | boolean | null | BlenderScriptValue[] | { [key: string]: BlenderScriptValue };
export interface BlenderScriptText {
  id: string;
  name: string;
  source: string;
  autoRun: boolean;
  trusted: boolean;
  registered: boolean;
}
export interface BlenderScriptProperty {
  name: string;
  type: 'float' | 'int' | 'bool' | 'string' | 'enum' | 'floatVector' | 'color';
  defaultValue: BlenderScriptValue;
  min: number;
  max: number;
  items: string[];
}
export interface BlenderRegisteredClass {
  id: string;
  kind: 'operator' | 'panel' | 'menu' | 'uiList' | 'propertyGroup' | 'gizmoGroup';
  /** Blender idname, e.g. `object.simple_operator`. */
  name: string;
  label: string;
  region: string;
  properties: BlenderScriptProperty[];
  poll: string;
  sourceTextId: string;
}
export interface BlenderAddon {
  id: string;
  name: string;
  version: string;
  category: string;
  description: string;
  enabled: boolean;
  bundled: boolean;
  repository: string;
  preferences: Record<string, string | number | boolean>;
}
export interface BlenderScripting {
  texts: BlenderScriptText[];
  activeTextId: string;
  frameCurrent: number;
  registered: BlenderRegisteredClass[];
  handlers: {
    id: string;
    event: string;
    textId: string;
    functionName: string;
    persistent: boolean;
  }[];
  timers: {
    id: string;
    textId: string;
    functionName: string;
    intervalSeconds: number;
    nextRunAt: number;
    repeat: boolean;
  }[];
  keymaps: {
    id: string;
    name: string;
    spaceType: string;
    bindings: { type: string; value: string; operator: string }[];
  }[];
  addons: BlenderAddon[];
  repositories: {
    id: string;
    name: string;
    url: string;
    index: { id: string; version: string }[];
  }[];
  driverFunctions: { name: string; expression: string }[];
  customProperties: Record<string, Record<string, BlenderScriptValue>>;
  consoleHistory: string[];
  consoleVars: Record<string, BlenderScriptValue>;
  trust: { autoRunEnabled: boolean; runOnLoad: boolean; trustedTextIds: string[] };
  limits: { maxSteps: number; maxOutputLines: number; timeoutMs: number };
  infoLog: { at: number; level: 'info' | 'warning' | 'error'; message: string }[];
  jobs: {
    id: string;
    textId: string;
    status: 'done' | 'error';
    startedAt: number;
    finishedAt: number;
    log: string[];
    error: string;
  }[];
}

/** Workspaces, editors & customisation (slice 37, §19). Engine in
 * workspaces.ts; mutated server-side, persisted in the document. */
export type BlenderEditorType =
  | 'viewport3d'
  | 'image'
  | 'uv'
  | 'shader'
  | 'geometryNode'
  | 'compositor'
  | 'textureNode'
  | 'timeline'
  | 'dopeSheet'
  | 'graph'
  | 'nla'
  | 'sequencer'
  | 'movieClip'
  | 'spreadsheet'
  | 'outliner'
  | 'properties'
  | 'fileBrowser'
  | 'assetBrowser'
  | 'text'
  | 'console'
  | 'info'
  | 'preferences'
  | 'drivers';
export interface BlenderEditorRegion {
  collapsed: boolean;
  side: 'left' | 'right' | 'top' | 'bottom';
}
export interface BlenderEditorArea {
  id: string;
  type: BlenderEditorType;
  /** Fractional rect within the workspace, 0..1. */
  x: number;
  y: number;
  width: number;
  height: number;
  regions: {
    header: BlenderEditorRegion;
    toolShelf: BlenderEditorRegion;
    sidebar: BlenderEditorRegion;
    statusBar: BlenderEditorRegion;
  };
}
export interface BlenderWorkspace {
  id: string;
  name: string;
  builtin: boolean;
  icon: string;
  areas: BlenderEditorArea[];
  activeAreaId: string;
  pinScene: boolean;
  sceneName: string;
  /** Add-on ids allowed in this workspace; empty = all enabled. */
  addonFilter: string[];
  propertiesTab: string;
}
// Type alias, not interface: aliases carry an implicit index signature,
// so this is assignable to the Record<string, unknown> workspace input.
export type BlenderWorkspacePreferences = {
  resolutionScale: number;
  lineWidth: number;
  showSplash: boolean;
  tooltips: boolean;
  pythonTooltips: boolean;
  developerExtras: boolean;
  themePreset: string;
  keymapPreset: string;
  fontSize: number;
  uiFont: string;
  monoFont: string;
  hinting: 'none' | 'slight' | 'full';
  subpixel: boolean;
  input: { dragThreshold: number; tabletPressure: boolean; emulateThreeButtonMouse: boolean };
  navigation: { orbitStyle: 'turntable' | 'trackball'; zoomToMouse: boolean; autoDepth: boolean };
  system: { memoryLimitMb: number; undoSteps: number; computeDevice: string };
  filePaths: { textures: string; fonts: string; sounds: string; scripts: string };
  saveLoad: { compressFile: boolean; loadUi: boolean; autoSave: boolean; autoSaveMinutes: number };
  animation: { frameRate: number; syncToAudio: boolean; defaultInterpolation: string };
  editing: { globalUndo: boolean; greasePencilUndo: boolean; sculptUndo: boolean };
  viewport: { quality: string; showGizmos: boolean; textSize: number };
  lights: { studioLight: string; matcap: string };
  colourManagement: { viewTransform: string; look: string; exposure: number; gamma: number };
};
export interface BlenderWorkspaces {
  workspaces: BlenderWorkspace[];
  activeWorkspaceId: string;
  preferences: BlenderWorkspacePreferences;
  theme: { name: string; colors: Record<string, string> };
  studioLights: {
    id: string;
    name: string;
    kind: 'studio' | 'matcap';
    builtin: boolean;
    dataUrl: string;
  }[];
  quickFavourites: Record<string, string[]>;
  favouritesMode: string;
  status: {
    dirty: boolean;
    saveState: 'saved' | 'unsaved' | 'autosaved';
    autosaveAt: number;
    activeTool: string;
    jobLabel: string;
    jobProgress: number;
  };
  history: { undo: string[]; redo: string[] };
  panels: { id: string; editorType: BlenderEditorType; revision: number; lastSeenAt: number }[];
  revision: number;
  layoutVersion: number;
  lastSavedAt: number;
}

/** Keyboard, mouse & input (slice 38, §20). Engine in input.ts;
 * mutated server-side, persisted in the document. */
export type BlenderKeymapPreset = 'blender' | 'industryCompatible';
export interface BlenderKeyBinding {
  id: string;
  operator: string;
  label: string;
  /** Mode/editor scope; 'global' matches everywhere in the panel. */
  context: string;
  /** Normalised chord, e.g. 'Shift+S', 'Numpad1', 'Ctrl+Tab'. */
  chord: string;
  enabled: boolean;
  builtin: boolean;
}
export interface BlenderModalKeymap {
  operator: string;
  confirm: string;
  cancel: string;
  axisX: string;
  axisY: string;
  axisZ: string;
  numericEntry: boolean;
}
// Type alias for the same Record<string, unknown> input reason as above.
export type BlenderInputPreferences = {
  numpadEmulation: boolean;
  emulateThreeButtonMouse: boolean;
  selectMouse: 'left' | 'right';
  dragThresholdPx: number;
  tweakEvents: boolean;
  continuousGrab: boolean;
  tabletPressure: boolean;
  tabletTilt: boolean;
  touchOrbit: boolean;
  touchPan: boolean;
  touchZoom: boolean;
  touchRotate: boolean;
  tapSelect: boolean;
  spacebarAction: 'play' | 'tools' | 'search';
  pieOnDrag: boolean;
  shortcutOs: 'auto' | 'mac' | 'windows';
};
export interface BlenderInput {
  preset: BlenderKeymapPreset;
  bindings: BlenderKeyBinding[];
  modalKeymaps: BlenderModalKeymap[];
  preferences: BlenderInputPreferences;
  palette: string[];
  gammaAwareDisplay: boolean;
  eyedropperSample: string;
}

/** Performance & large scenes (slice 39, §21). Engine in
 * performance.ts; mutated server-side, persisted in the document. */
export type BlenderPerfJobKind = 'simulation' | 'render' | 'bake';
export type BlenderPerfJobStatus = 'queued' | 'running' | 'paused' | 'cancelled' | 'done';
export interface BlenderPerfJob {
  id: string;
  kind: BlenderPerfJobKind;
  label: string;
  /** Higher runs first. */
  priority: number;
  status: BlenderPerfJobStatus;
  /** 0..1 */
  progress: number;
  resumable: boolean;
  createdAt: number;
}
export interface BlenderPerfUndoStep {
  id: string;
  label: string;
  kind: 'mesh' | 'sculpt' | 'transform' | 'other';
  /** Stored delta bytes (delta undo) vs full snapshot bytes. */
  deltaBytes: number;
  snapshotBytes: number;
  at: number;
}
export interface BlenderPerfPresence {
  actorId: string;
  name: string;
  color: string;
  selectedObjectIds: string[];
  activeObjectId: string;
  lastSeenAt: number;
}
export interface BlenderPerformance {
  frameBudget: { targetFps: number; referenceTriangles: number };
  simplify: {
    enabled: boolean;
    subdivLevelsViewport: number;
    subdivLevelsRender: number;
    textureSizeLimit: number;
    childParticleRatio: number;
    aoSteps: number;
    volumeSteps: number;
    cullCameraFrustum: boolean;
  };
  streaming: {
    chunkSizeKb: number;
    compression: 'none' | 'gzip' | 'brotli';
    lodEnabled: boolean;
    lodDistances: number[];
    proxyRatio: number;
  };
  depsgraph: { parallelEvaluation: boolean; workerCount: number };
  undo: {
    stepLimit: number;
    memoryBudgetMb: number;
    deltaUndo: boolean;
    steps: BlenderPerfUndoStep[];
  };
  jobs: { maxConcurrent: number; queue: BlenderPerfJob[] };
  save: { backgroundSave: boolean; autosaveMinutes: number };
  load: { progressive: boolean; placeholderBounds: boolean; objectsPerBatch: number };
  textureCache: {
    budgetMb: number;
    eviction: 'lru' | 'lfu';
    lastUsed: Record<string, number>;
    useCounts: Record<string, number>;
  };
  renderer: {
    path: 'auto' | 'webgpu' | 'webgl2';
    panelLazyLoad: boolean;
    panelChunkBudgetKb: number;
  };
  collaboration: {
    presenceEnabled: boolean;
    remoteSelection: boolean;
    conflictStrategy: 'lastWriter' | 'actorTiebreak';
    presence: BlenderPerfPresence[];
  };
}

export interface BlenderSceneDocument {
  schemaVersion: 1;
  objects: BlenderObject[];
  assets: Record<string, BlenderAsset>;
  /** Saved brush assets per mode (slice 19); absent on older scenes. */
  brushAssets?: import('.././brush-assets').BrushAsset[];
  /** Material data-blocks (slice 21, §8); absent on older scenes. */
  materials?: BlenderMaterial[] | undefined;
  /** Image data-blocks (slice 23, §8); absent on older scenes. */
  images?: BlenderImage[] | undefined;
  /** Shader node group data-blocks (slice 25, §8). */
  nodeGroups?: BlenderNodeGroup[] | undefined;
  /** World data-blocks (slice 26, §8); absent on older scenes. */
  worlds?: BlenderWorld[] | undefined;
  activeWorldId?: string | undefined;
  /** Geometry node group data-blocks (slice 27, §9). */
  geometryNodeGroups?: BlenderGeometryNodeGroup[] | undefined;
  /** Particle systems (slice 28, §10); absent on older scenes. */
  particleSystems?: BlenderParticleSystem[] | undefined;
  /** Physics world (slice 29, §11); absent on older scenes. */
  physics?: BlenderPhysicsWorld | undefined;
  /** Armatures (slice 30, §12); absent on older scenes. */
  armatures?: BlenderArmature[] | undefined;
  /** Animation data (slice 31, §13); absent on older scenes. */
  animation?: BlenderAnimationData | undefined;
  /** Grease Pencil data-blocks (slice 32, §14); absent on older scenes. */
  greasePencils?: BlenderGreasePencil[] | undefined;
  /** Rendering & compositor (slice 33, §15); absent on older scenes. */
  render?: BlenderRenderSettings | undefined;
  /** Video sequencer (slice 34, §16); absent on older scenes. */
  sequencer?: BlenderSequencer | undefined;
  /** Motion tracking & masking (slice 35, §17); absent on older scenes. */
  tracking?: BlenderTracking | undefined;
  /** Scripting & add-ons (slice 36, §18); absent on older scenes. */
  scripting?: BlenderScripting | undefined;
  /** Workspaces/editors/customisation (slice 37, §19). */
  workspaces?: BlenderWorkspaces | undefined;
  /** Keyboard/mouse/input (slice 38, §20); absent on older scenes. */
  input?: BlenderInput | undefined;
  /** Performance & large scenes (slice 39, §21); absent on older scenes. */
  performance?: BlenderPerformance | undefined;
}

export const identityTransform = (): BlenderTransform => ({
  position: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
});

export function defaultSceneDocument(): BlenderSceneDocument {
  return {
    schemaVersion: 1,
    assets: {},
    worlds: [
      {
        id: 'world',
        name: 'World',
        fakeUser: false,
        useNodes: true,
        color: [0.05, 0.05, 0.05],
        strength: 1,
        mist: { use: false, start: 5, depth: 25, height: 0, falloff: 'quadratic' },
      },
    ],
    activeWorldId: 'world',
    objects: [
      {
        id: 'cube',
        name: 'Cube',
        kind: 'primitive',
        primitive: 'cube',
        transform: { position: [0, 1, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        color: '#8a8f98',
        visible: true,
      },
      {
        id: 'camera',
        name: 'Camera',
        kind: 'camera',
        transform: { position: [7, 5, 7], rotation: [0, 0, 0], scale: [1, 1, 1] },
        camera: {
          type: 'perspective',
          focalLength: 50,
          sensorWidth: 36,
          sensorHeight: 24,
          sensorFit: 'horizontal',
          shiftX: 0,
          shiftY: 0,
          clipStart: 0.1,
          clipEnd: 100,
          orthoScale: 6,
          useDepthOfField: false,
          focusDistance: 10,
          fStop: 2.8,
          apertureBlades: 0,
          apertureRotation: 0,
          apertureRatio: 1,
          passepartoutAlpha: 0.5,
          showSafeAreas: false,
          backgroundImages: [],
        },
        color: '#ffffff',
        visible: true,
      },
      {
        id: 'light',
        name: 'Light',
        kind: 'light',
        transform: { position: [4, 6, 2], rotation: [0, 0, 0], scale: [1, 1, 1] },
        light: {
          type: 'point',
          energy: 1000,
          color: '#ffffff',
          radius: 0.1,
          shape: 'square',
          sizeY: 1,
          spotSize: Math.PI / 3,
          spotBlend: 0.15,
          shadow: true,
          shadowRadius: 1,
          useCustomDistance: false,
          cutoffDistance: 0,
          specularFactor: 1,
        },
        color: '#ffffff',
        visible: true,
      },
    ],
  };
}
