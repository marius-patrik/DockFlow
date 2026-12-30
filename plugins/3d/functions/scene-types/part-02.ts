/** Part 2 of 4 — split from ../scene-types.ts; entry re-exports all parts. */
import type {
  BlenderCamera,
  BlenderCurve,
  BlenderEmpty,
  BlenderLattice,
  BlenderLight,
  BlenderMaterialSlot,
  BlenderMesh,
  BlenderMetaballElement,
  BlenderObjectKind,
  BlenderShaderLink,
  BlenderSpeaker,
  BlenderSurface,
  BlenderText,
  BlenderTransform,
  BlenderVolumeGrid,
  PrimitiveKind,
  Vec3,
  VolumeDisplay,
} from './part-01';
import type { BlenderGreasePencil } from './part-03';

/** Principled Volume shader binding (slice 13): which grid drives
 * density/colour/emission plus the physical parameters a renderer
 * consumes (anisotropy, absorption, blackbody). Stored as data; the
 * viewport echoes the threshold mesh, full volumetrics are §15. */
export interface BlenderVolumeShader {
  densityAttribute: string;
  densityScale: number;
  color: string;
  anisotropy: number;
  absorptionColor: string;
  emissionStrength: number;
  emissionColor: string;
  blackbodyIntensity: number;
  temperatureAttribute: string;
}

/** Volume data (slice 13): a dense voxel domain centred on the
 * object origin with named grids (density always present), evaluated
 * by evaluate-volume.ts — statistics, threshold (volume-to-mesh)
 * polygonisation of exposed voxel faces, slice extraction. Domain
 * `size` is the world extents; voxel size derives per axis. */
export interface BlenderVolume {
  /** Voxels per axis, 2..64, product capped. */
  resolution: [number, number, number];
  /** Domain extents in world units, centred on the origin. */
  size: Vec3;
  grids: BlenderVolumeGrid[];
  /** Render step rate (Blender Volume Step Rate), 0.01..10. */
  stepRate: number;
  /** Density clipping: values below/above are clipped in display
   * and threshold evaluation (Blender clipping start/end). */
  clipMin: number;
  clipMax: number;
  /** Isosurface level for the threshold mesh / convert-to-mesh. */
  threshold: number;
  display: VolumeDisplay;
  /** Slice display plane: axis + normalised position 0..1. */
  sliceAxis: 0 | 1 | 2;
  slicePosition: number;
  shader: BlenderVolumeShader;
}

export type PointAttributeType = 'float' | 'int' | 'bool' | 'vector' | 'color';
export type PointAttributeValue = number | boolean | Vec3 | string;

/** A named per-point attribute column (slice 13), the geometry-nodes
 * attribute equivalent: one value per point, typed. Colour values
 * are #rrggbb, vector values Vec3. */
export interface BlenderPointAttribute {
  id?: string | undefined;
  name: string;
  type: PointAttributeType;
  values: PointAttributeValue[];
}

export interface BlenderCloudPoint {
  id?: string | undefined;
  co: Vec3;
  /** Point radius (Blender point radius attribute), world units. */
  radius: number;
  /** Point colour, #rrggbb. */
  color: string;
}

/** Point cloud data (slice 13): points with radius + colour and
 * typed attribute columns, evaluated by evaluate-point-cloud.ts —
 * statistics, distribution presets (grid/sphere/box/helix),
 * convert-to-mesh (octahedron per point) and glTF POINTS export.
 * Geometry-nodes source/sink behaviour is §9. */
export interface BlenderPointCloud {
  points: BlenderCloudPoint[];
  attributes: BlenderPointAttribute[];
  /** Viewport point size multiplier over the point radius. */
  displaySize: number;
  showRadius: boolean;
}

export interface BlenderMetaball {
  elements: BlenderMetaballElement[];
  /** Isosurface level of the summed field. */
  threshold: number;
  /** Polygonisation cell size for the viewport evaluation. */
  resolution: number;
  /** Polygonisation cell size for export/render evaluation. */
  renderResolution: number;
  display: 'mesh' | 'wire' | 'bounds';
}

/** Geometry Nodes (slice 27, §9): node-group data-blocks evaluated
 * server-side as a modifier. Typed sockets, field evaluation,
 * instances and named attributes live in geometry-nodes.ts; the
 * contract is .agents/notes/requirements/blender-geometry-nodes.md. */
export type BlenderGeometrySocketType =
  'geometry' | 'float' | 'int' | 'bool' | 'vector' | 'color' | 'string' | 'material' | 'object';

export type BlenderGeometrySocketValue = number | Vec3 | boolean | string;

export interface BlenderGeometryInterfaceSocket {
  name: string;
  type: BlenderGeometrySocketType;
  default?: BlenderGeometrySocketValue | undefined;
  tooltip?: string | undefined;
}

export interface BlenderGeometryNode {
  id: string;
  type: string;
  name: string;
  x: number;
  y: number;
  muted?: boolean | undefined;
  inputs: Record<string, BlenderGeometrySocketValue>;
  props: Record<string, string | number | boolean>;
}

export interface BlenderGeometryNodeGroup {
  id: string;
  name: string;
  fakeUser: boolean;
  interface: {
    inputs: BlenderGeometryInterfaceSocket[];
    outputs: BlenderGeometryInterfaceSocket[];
  };
  nodes: BlenderGeometryNode[];
  links: BlenderShaderLink[];
}

/** Particles & Hair (slice 28, §10): per-object particle systems
 * evaluated deterministically server-side by particles.ts; contract
 * .agents/notes/requirements/blender-particles.md. */
export type BlenderParticleType = 'emitter' | 'hair';
export type BlenderParticleEmitFrom = 'faces' | 'verts' | 'volume';
export type BlenderParticleDistribution = 'jittered' | 'random' | 'grid';
export type BlenderParticlePhysics = 'newtonian' | 'keyed' | 'boids' | 'fluid' | 'none';
export type BlenderParticleRenderType = 'halo' | 'line' | 'path' | 'object' | 'collection' | 'none';
export type BlenderParticleChildrenType = 'none' | 'simple' | 'interpolated';
export type BlenderParticleKink = 'none' | 'curl' | 'radial' | 'wave' | 'braid' | 'spiral';

export interface BlenderParticleSettings {
  count: number;
  frameStart: number;
  frameEnd: number;
  lifetime: number;
  lifetimeRandom: number;
  emitFrom: BlenderParticleEmitFrom;
  distribution: BlenderParticleDistribution;
  velocityNormal: number;
  velocityTangent: number;
  velocityObject: number;
  velocityRandom: number;
  physicsType: BlenderParticlePhysics;
  mass: number;
  drag: number;
  damping: number;
  brownian: number;
  gravityWeight: number;
  subframes: number;
  renderType: BlenderParticleRenderType;
  size: number;
  scaleRandom: number;
  rotation: number;
  materialSlot: number;
  instanceObjectId?: string | undefined;
  instanceCollection?: string | undefined;
  childrenType: BlenderParticleChildrenType;
  childrenDisplay: number;
  childrenRender: number;
  clump: number;
  roughness: number;
  kink: BlenderParticleKink;
  kinkAmount: number;
  kinkFrequency: number;
  hairLength: number;
  hairSegments: number;
  hairSteps: number;
  rootRadius: number;
  tipRadius: number;
  closeTip: boolean;
  dynamicsMass: number;
  dynamicsStiffness: number;
  dynamicsDamping: number;
  pinGoal: number;
  densityGroup?: string | undefined;
  lengthGroup?: string | undefined;
}

export interface BlenderParticleSystem {
  id: string;
  objectId: string;
  name: string;
  type: BlenderParticleType;
  seed: number;
  showViewport: boolean;
  showRender: boolean;
  settings: BlenderParticleSettings;
  /** Hair groom columns aligned with parent strand indices. */
  groom?: { lengthScale: number[]; offsets: Vec3[] } | undefined;
  cache?: { baked: boolean; frameStart: number; frameEnd: number; frames: number[] } | undefined;
}

/** Physics & Simulation (slice 29, §11): rigid-body world, force
 * fields and constraints evaluated deterministically server-side
 * by physics.ts; contract .agents/notes/requirements/blender-physics.md. */
export type BlenderRigidBodyType = 'active' | 'passive';
export type BlenderCollisionShape =
  'box' | 'sphere' | 'capsule' | 'cylinder' | 'cone' | 'convexHull' | 'mesh' | 'compound';
export type BlenderForceFieldType =
  | 'force'
  | 'vortex'
  | 'magnetic'
  | 'harmonic'
  | 'charge'
  | 'lennardJones'
  | 'wind'
  | 'curveGuide'
  | 'texture'
  | 'smokeFlow'
  | 'turbulence'
  | 'drag'
  | 'boid';
export type BlenderRigidConstraintType =
  'fixed' | 'point' | 'hinge' | 'slider' | 'piston' | 'generic' | 'genericSpring' | 'motor';

export interface BlenderCollisionSettings {
  damping: number;
  friction: number;
  stickiness: number;
  thicknessOuter: number;
  thicknessInner: number;
  killParticles: boolean;
  absorption: number;
}

export interface BlenderRigidBody {
  id: string;
  objectId: string;
  type: BlenderRigidBodyType;
  mass: number;
  shape: BlenderCollisionShape;
  friction: number;
  restitution: number;
  linearDamping: number;
  angularDamping: number;
  collisionMargin: number;
  collisionGroups: number[];
  useDeactivation: boolean;
  deactivateLinearVelocity: number;
  deactivateAngularVelocity: number;
  startAsleep: boolean;
  kinematic: boolean;
  initialVelocity: Vec3;
  initialAngularVelocity: Vec3;
  collision: BlenderCollisionSettings;
}

export interface BlenderForceField {
  id: string;
  objectId: string;
  type: BlenderForceFieldType;
  strength: number;
  flow: number;
  noise: number;
  seed: number;
  falloffPower: number;
  minDistance: number;
  maxDistance: number;
  direction: Vec3;
  weights: {
    gravity: number;
    particles: number;
    rigidBody: number;
    cloth: number;
    softBody: number;
  };
}

export interface BlenderRigidConstraint {
  id: string;
  name: string;
  type: BlenderRigidConstraintType;
  objectA: string;
  objectB: string;
  enabled: boolean;
  breakable: boolean;
  breakingThreshold: number;
  collideConnected: boolean;
  limitMin: number;
  limitMax: number;
  springStiffness: number;
  springDamping: number;
  motorSpeed: number;
  motorTorque: number;
}

export interface BlenderPhysicsWorld {
  gravity: Vec3;
  stepsPerSecond: number;
  solverIterations: number;
  splitImpulse: boolean;
  timeScale: number;
  frameStart: number;
  frameEnd: number;
  bodies: BlenderRigidBody[];
  fields: BlenderForceField[];
  constraints: BlenderRigidConstraint[];
  cache?:
    | {
        baked: boolean;
        frameStart: number;
        frameEnd: number;
        frames: Array<{ frame: number; positions: Record<string, Vec3>; hash: string }>;
      }
    | undefined;
}

/** Rigging & armature (slice 30, §12): bones, collections, pose
 * library, bone constraints and skin bindings evaluated by
 * armature.ts; contract .agents/notes/plans/blender-armature.md. Weights
 * live in mesh vertex groups named after deform bones. */
export type BlenderArmatureDisplay = 'octahedral' | 'stick' | 'bBone' | 'envelope' | 'wire';
export type BlenderBoneConstraintType =
  | 'ik'
  | 'splineIk'
  | 'stretchTo'
  | 'copyLocation'
  | 'copyRotation'
  | 'copyScale'
  | 'copyTransforms'
  | 'action'
  | 'limitLocation'
  | 'limitRotation'
  | 'dampedTrack'
  | 'trackTo';
export type BlenderSkinMode = 'automatic' | 'envelope' | 'empty';

export interface BlenderPoseTransform {
  location: Vec3;
  /** Euler XYZ radians. */
  rotation: Vec3;
  scale: Vec3;
}

export interface BlenderBoneConstraint {
  id: string;
  type: BlenderBoneConstraintType;
  targetObjectId?: string | undefined;
  /** Subtarget bone name on the target armature. */
  targetBone?: string | undefined;
  influence: number;
  chainCount: number;
  iterations: number;
}

export interface BlenderBone {
  id: string;
  name: string;
  parentId?: string | undefined;
  head: Vec3;
  tail: Vec3;
  roll: number;
  envelopeDistance: number;
  envelopeHeadRadius: number;
  envelopeTailRadius: number;
  bboneSegments: number;
  bboneEasing: number;
  inheritScale: boolean;
  inheritRotation: boolean;
  localLocation: boolean;
  connected: boolean;
  deform: boolean;
  collections: string[];
  customShapeObjectId?: string | undefined;
  customShapeScale: number;
  customShapeWireframe: boolean;
  pose: BlenderPoseTransform;
  constraints: BlenderBoneConstraint[];
}

export interface BlenderBoneCollection {
  id: string;
  name: string;
  solo: boolean;
  hidden: boolean;
  color: string;
}

export interface BlenderPoseAsset {
  id: string;
  name: string;
  transforms: Record<string, BlenderPoseTransform>;
}

export interface BlenderSkinBinding {
  objectId: string;
  mode: BlenderSkinMode;
}

export interface BlenderArmature {
  id: string;
  name: string;
  objectId?: string | undefined;
  displayType: BlenderArmatureDisplay;
  showNames: boolean;
  showAxes: boolean;
  inFront: boolean;
  fadeUnselected: boolean;
  posePosition: 'pose' | 'rest';
  bones: BlenderBone[];
  collections: BlenderBoneCollection[];
  poseLibrary: BlenderPoseAsset[];
  skinBindings: BlenderSkinBinding[];
}

/** Modifier stack entry (slice 3): non-destructive, evaluated in order
 * by evaluate-modifiers.ts; apply bakes the evaluated mesh. */
export type BlenderModifier =
  | {
      id: string;
      name: string;
      showViewport: boolean;
      showRender: boolean;
      type: 'array';
      count: number;
      offset: Vec3;
    }
  | {
      id: string;
      name: string;
      showViewport: boolean;
      showRender: boolean;
      type: 'mirror';
      axes: [boolean, boolean, boolean];
      mergeDistance: number;
    }
  | {
      id: string;
      name: string;
      showViewport: boolean;
      showRender: boolean;
      type: 'subdivision';
      levels: number;
      subdivisionType: 'catmullClark' | 'simple';
    }
  | {
      id: string;
      name: string;
      showViewport: boolean;
      showRender: boolean;
      type: 'solidify';
      thickness: number;
      offset: number;
    }
  | {
      id: string;
      name: string;
      showViewport: boolean;
      showRender: boolean;
      type: 'simpleDeform';
      mode: 'twist' | 'bend' | 'taper' | 'stretch';
      axis: 0 | 1 | 2;
      angle: number;
      factor: number;
    }
  | { id: string; name: string; showViewport: boolean; showRender: boolean; type: 'triangulate' }
  | {
      id: string;
      name: string;
      showViewport: boolean;
      showRender: boolean;
      type: 'lattice';
      /** Lattice object driving the deformation, or null. */
      latticeId: string | null;
      /** Blend factor: 0 = undeformed, 1 = full lattice deformation. */
      strength: number;
    }
  | {
      id: string;
      name: string;
      showViewport: boolean;
      showRender: boolean;
      type: 'smooth';
      factor: number;
      iterations: number;
    }
  | {
      id: string;
      name: string;
      showViewport: boolean;
      showRender: boolean;
      type: 'geometryNodes';
      /** Geometry node group data-block driving this modifier. */
      groupId: string | null;
      /** Exposed interface input values, by socket name. */
      inputs: Record<string, BlenderGeometrySocketValue>;
    };

export type BlenderConstraintType =
  | 'copyLocation'
  | 'copyRotation'
  | 'copyScale'
  | 'copyTransforms'
  | 'limitLocation'
  | 'limitRotation'
  | 'limitScale'
  | 'dampedTrack';

export interface BlenderConstraint {
  id: string;
  name: string;
  type: BlenderConstraintType;
  enabled: boolean;
  influence: number;
  axes: [boolean, boolean, boolean];
  targetId: string | null;
  min?: Vec3 | undefined;
  max?: Vec3 | undefined;
}

export interface BlenderObject {
  id: string;
  name: string;
  kind: BlenderObjectKind;
  primitive?: PrimitiveKind | undefined;
  /** Editable mesh; materialised from the primitive on first edit. */
  mesh?: BlenderMesh;
  curve?: BlenderCurve;
  surface?: BlenderSurface;
  metaball?: BlenderMetaball;
  text?: BlenderText | undefined;
  lattice?: BlenderLattice;
  empty?: BlenderEmpty;
  light?: BlenderLight;
  camera?: BlenderCamera;
  speaker?: BlenderSpeaker;
  volume?: BlenderVolume;
  pointCloud?: BlenderPointCloud;
  greasePencil?: BlenderGreasePencil;
  /** Imported glTF asset id for kind 'mesh'. */
  assetId?: string;
  parentId?: string | null | undefined;
  transform: BlenderTransform;
  modifiers?: BlenderModifier[];
  constraints?: BlenderConstraint[];
  /** Material slots (slice 21); faces pick a slot via
   * mesh.faceMaterialIndices. */
  materialSlots?: BlenderMaterialSlot[] | undefined;
  activeMaterialSlot?: number | undefined;
  /** Base colour, #rrggbb. */
  color: string;
  visible: boolean;
}

export interface BlenderAsset {
  id: string;
  name: string;
  mime: string;
  dataBase64: string;
}

/** Animation (slice 31, §13): actions/F-curves/drivers/NLA/markers/
 * shape keys evaluated by animation.ts; contract
 * .agents/notes/plans/blender-animation.md. */
export type BlenderKeyframeType = 'keyframe' | 'breakdown' | 'extreme' | 'jitter' | 'movingHold';
export type BlenderInterpolation = 'constant' | 'linear' | 'bezier';
export type BlenderEasing =
  | 'auto'
  | 'sine'
  | 'quad'
  | 'cubic'
  | 'quart'
  | 'quint'
  | 'expo'
  | 'circ'
  | 'back'
  | 'bounce'
  | 'elastic';
export type BlenderEasingMode = 'in' | 'out' | 'inOut';
export type BlenderHandleType = 'free' | 'aligned' | 'vector' | 'auto' | 'autoClamped';
export type BlenderExtrapolation = 'constant' | 'linear';
export type BlenderFCurveModifierType =
  'generator' | 'builtIn' | 'cycles' | 'noise' | 'limits' | 'stepped';
export type BlenderDriverType = 'scripted' | 'averaged' | 'sum' | 'min' | 'max';
export type BlenderNlaBlend = 'replace' | 'combine' | 'add' | 'subtract' | 'multiply';
export type BlenderNlaExtrapolation = 'hold' | 'holdForward' | 'nothing';

export interface BlenderKeyframe {
  frame: number;
  value: number;
  type: BlenderKeyframeType;
  interpolation: BlenderInterpolation;
  easing: BlenderEasing;
  easingMode: BlenderEasingMode;
  handleLeft: [number, number];
  handleRight: [number, number];
  handleType: BlenderHandleType;
}
export interface BlenderFCurveModifier {
  id: string;
  type: BlenderFCurveModifierType;
  mute: boolean;
  /** generator coefficients / built-in amplitude,phase / cycles counts /
   * noise scale,strength,offset,seed / limits minX,maxX,minY,maxY / stepped size,offset */
  params: number[];
  mode: string;
}
export interface BlenderFCurve {
  id: string;
  /** e.g. objects.cube.transform.position */
  dataPath: string;
  arrayIndex: number;
  group: string;
  mute: boolean;
  extrapolation: BlenderExtrapolation;
  keyframes: BlenderKeyframe[];
  modifiers: BlenderFCurveModifier[];
}
