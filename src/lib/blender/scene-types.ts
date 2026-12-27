/** Blender editor scene document (docs/plans/blender-editor.md §2).
 * Authoritative copy lives server-side; the panel holds a view model. */

export type Vec3 = [number, number, number];

export type PrimitiveKind = 'cube' | 'sphere' | 'cylinder' | 'cone' | 'plane' | 'torus';
export type BlenderObjectKind =
  | 'primitive'
  | 'mesh'
  | 'curve'
  | 'surface'
  | 'metaball'
  | 'text'
  | 'lattice'
  | 'camera'
  | 'light'
  | 'empty'
  | 'speaker';

export interface BlenderTransform {
  position: Vec3;
  /** Euler XYZ radians. */
  rotation: Vec3;
  scale: Vec3;
}

/** Editable mesh data (slice 2): shared vertices + polygon faces
 * (ngons allowed). Edges are derived. Operators in mesh-operators.ts
 * are the mutation path, executed server-side. */
export interface BlenderMesh {
  vertices: Vec3[];
  faces: number[][];
  shadeSmooth?: boolean;
}

/** Curve data (slice 7): splines evaluated server-side by
 * evaluate-curve.ts into a tube (bevel depth), an extruded filled
 * profile (extrude depth on a cyclic spline), or a viewport line. */
export type CurveHandleType = 'free' | 'aligned' | 'vector' | 'auto';
export type CurveSplineType = 'bezier' | 'nurbs' | 'poly';

export interface BlenderCurvePoint {
  id?: string;
  co: Vec3;
  handleLeft?: Vec3;
  handleRight?: Vec3;
  handleType: CurveHandleType;
  /** Bevel radius multiplier at this point (Alt+S in Blender). */
  radius: number;
  /** Twist of the bevel profile at this point, radians (Ctrl+T). */
  tilt: number;
  /** NURBS weight. */
  weight: number;
}

export interface BlenderSpline {
  id?: string;
  type: CurveSplineType;
  cyclic: boolean;
  /** NURBS order (degree + 1), 2..6. */
  order: number;
  /** NURBS endpoint interpolation (clamped knots). */
  useEndpoint: boolean;
  points: BlenderCurvePoint[];
}

export interface BlenderCurve {
  splines: BlenderSpline[];
  /** Samples per segment when evaluating. */
  resolutionU: number;
  /** Tube radius; 0 = no bevel. */
  bevelDepth: number;
  /** Bevel profile resolution; ring segments = 4 * (bevelResolution + 1). */
  bevelResolution: number;
  /** Extrusion depth for cyclic filled splines (along local Y). */
  extrudeDepth: number;
  fillCaps: boolean;
  twistMethod: 'minimum' | 'zUp';
}

/** Metaball data (slice 8): implicit-field elements polygonised
 * server-side by evaluate-metaball.ts (marching tetrahedra). Objects
 * whose names share the prefix before the first dot form one family:
 * the basis object (shortest name) owns threshold/resolution/display
 * and renders the combined surface, as in Blender. */
/** NURBS surface data (slice 10): a tensor-product rational B-spline
 * control net evaluated server-side by evaluate-surface.ts. Points are
 * row-major: index = v * pointsU + u. */
export interface BlenderSurfacePoint {
  id?: string;
  co: Vec3;
  /** Rational weight; higher pulls the surface toward the point. */
  weight: number;
}

export interface BlenderSurface {
  points: BlenderSurfacePoint[];
  pointsU: number;
  pointsV: number;
  /** Order (degree + 1) per direction, 2..6, clamped to the net size. */
  orderU: number;
  orderV: number;
  cyclicU: boolean;
  cyclicV: boolean;
  /** Endpoint interpolation (clamped knots) per direction. */
  endpointU: boolean;
  endpointV: boolean;
  /** Samples per segment when evaluating, per direction. */
  resolutionU: number;
  resolutionV: number;
}

export type LatticeInterpolation = 'linear' | 'cardinal' | 'bspline';

/** Lattice data (slice 11): a U x V x W control-point grid spanning
 * the unit box [-0.5, 0.5]^3 in lattice-object local space, evaluated
 * by evaluate-lattice.ts. Points are row-major:
 * index = (w * resolutionV + v) * resolutionU + u. The rest grid is
 * the identity deformation for linear interpolation. */
export interface BlenderLattice {
  points: Vec3[];
  /** Control points per axis (Blender Resolution U/V/W), 2..64. */
  resolutionU: number;
  resolutionV: number;
  resolutionW: number;
  interpolationU: LatticeInterpolation;
  interpolationV: LatticeInterpolation;
  interpolationW: LatticeInterpolation;
  /** Deform vertices outside the lattice box too (extrapolated). */
  useOutside: boolean;
}

export type MetaballElementType = 'ball' | 'capsule' | 'plane' | 'ellipsoid' | 'cube';

export interface BlenderMetaballElement {
  id?: string;
  type: MetaballElementType;
  co: Vec3;
  /** Element orientation, Euler XYZ radians. */
  rotation: Vec3;
  /** Influence radius: the field reaches zero at this distance from
   * the element core shape. */
  radius: number;
  /** Falloff exponent: higher is a sharper, fuller surface. */
  stiffness: number;
  /** Core half-extents per type: capsule half-length (Z), plane
   * half-size (X/Y), ellipsoid axis multipliers, cube half-size. */
  size: Vec3;
  /** Negative elements subtract from the field. */
  negative: boolean;
}

export type TextAlignX = 'left' | 'center' | 'right' | 'justify';
export type TextAlignY = 'top' | 'topBaseline' | 'middle' | 'bottomBaseline' | 'bottom';
export type TextFillMode = 'both' | 'front' | 'back' | 'none';

/** Text data (slice 9): body shaped server-side with HarfBuzz
 * (illustrator-text shapeRun) into glyph outlines, laid out and
 * extruded by evaluate-text.ts. The evaluated mesh is cached on
 * object.mesh by the server on every text mutation, so the viewport,
 * modifiers, convert-to-mesh and glTF export consume it like any
 * other evaluated mesh; the text data stays the source of truth. */
export interface BlenderText {
  body: string;
  fontFamily: string;
  bold: boolean;
  italic: boolean;
  /** Cap-to-baseline scale: 1 em = size world units. */
  size: number;
  alignX: TextAlignX;
  alignY: TextAlignY;
  /** Advance multipliers (Blender spacing factors), 1 = font default. */
  characterSpacing: number;
  wordSpacing: number;
  lineSpacing: number;
  /** Italic shear: x += shear * y. */
  shear: number;
  /** Extrusion depth along local Z, centred. */
  extrudeDepth: number;
  bevelDepth: number;
  bevelResolution: number;
  /** Contour offset: positive fattens glyphs, negative thins them. */
  offset: number;
  /** Bezier flattening segments per curve segment. */
  resolution: number;
  fillMode: TextFillMode;
  /** Wrap width in world units; 0 = no text box. */
  textBoxWidth: number;
  /** Curve object the text follows (text on curve), or null. */
  followCurveId: string | null;
}

export type EmptyDisplayType =
  'plainAxes' | 'arrows' | 'singleArrow' | 'circle' | 'cube' | 'sphere' | 'cone' | 'image';

/** Empty data (slice 12): a non-rendering reference object. The image
 * display shows a scene asset (imageAssetId) as a billboard plane in
 * the viewport; depth/visibility flags mirror Blender's empty-image
 * settings (front = always on top, back = behind geometry). */
export interface BlenderEmpty {
  displayType: EmptyDisplayType;
  /** Helper size in world units (Blender Empty Display Size). */
  displaySize: number;
  imageAssetId: string | null;
  /** Image opacity 0..1 (Blender transparency, stored as opacity). */
  imageOpacity: number;
  /** Image anchor offset, fractions of the image size (-1..1). */
  imageOffset: [number, number];
  imageDepth: 'default' | 'front' | 'back';
  showInOrthographic: boolean;
  showInPerspective: boolean;
  showInSideViews: boolean;
}

export type LightType = 'point' | 'sun' | 'spot' | 'area';
export type AreaLightShape = 'square' | 'rectangle' | 'disk' | 'ellipse';

/** Light data (slice 12). Energy is watts for point/spot/area and
 * irradiance strength for sun, as in Blender. Colour is the light
 * colour, separate from the object's viewport colour. */
export interface BlenderLight {
  type: LightType;
  energy: number;
  color: string;
  /** Point/spot soft-shadow radius; area size for square/disk. */
  radius: number;
  /** Area shape and second size for rectangle/ellipse. */
  shape: AreaLightShape;
  sizeY: number;
  /** Spot cone full angle, radians. */
  spotSize: number;
  /** Spot edge softness 0..1. */
  spotBlend: number;
  shadow: boolean;
  /** Shadow softness radius multiplier. */
  shadowRadius: number;
  useCustomDistance: boolean;
  cutoffDistance: number;
  specularFactor: number;
}

export interface CameraBackgroundImage {
  assetId: string;
  opacity: number;
  depth: 'back' | 'front';
}

/** Camera data (slice 12): lens/sensor/clip/shift, depth of field and
 * passepartout, background reference images. FOV derives from focal
 * length + sensor (scene-objects.ts cameraFieldOfView). */
export interface BlenderCamera {
  type: 'perspective' | 'orthographic';
  focalLength: number;
  sensorWidth: number;
  sensorHeight: number;
  sensorFit: 'horizontal' | 'vertical' | 'auto';
  shiftX: number;
  shiftY: number;
  clipStart: number;
  clipEnd: number;
  orthoScale: number;
  useDepthOfField: boolean;
  focusDistance: number;
  fStop: number;
  apertureBlades: number;
  apertureRotation: number;
  apertureRatio: number;
  /** Passepartout darkness outside the frame, 0..1. */
  passepartoutAlpha: number;
  showSafeAreas: boolean;
  backgroundImages: CameraBackgroundImage[];
}

export type SpeakerDistanceModel = 'inverse' | 'linear' | 'exponential';

/** Speaker data (slice 12): positional-audio source settings. Gain at
 * a listener position derives from volume, the distance attenuation
 * model and the cone (scene-objects.ts speakerGainAt). */
export interface BlenderSpeaker {
  soundAssetId: string | null;
  volume: number;
  pitch: number;
  muted: boolean;
  distanceModel: SpeakerDistanceModel;
  /** Attenuation exponent/factor for the distance model. */
  attenuation: number;
  distanceReference: number;
  distanceMaximum: number;
  /** Cone inner/outer full angles, radians. */
  coneInnerAngle: number;
  coneOuterAngle: number;
  coneOuterVolume: number;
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
  min?: Vec3;
  max?: Vec3;
}

export interface BlenderObject {
  id: string;
  name: string;
  kind: BlenderObjectKind;
  primitive?: PrimitiveKind;
  /** Editable mesh; materialised from the primitive on first edit. */
  mesh?: BlenderMesh;
  curve?: BlenderCurve;
  surface?: BlenderSurface;
  metaball?: BlenderMetaball;
  text?: BlenderText;
  lattice?: BlenderLattice;
  empty?: BlenderEmpty;
  light?: BlenderLight;
  camera?: BlenderCamera;
  speaker?: BlenderSpeaker;
  /** Imported glTF asset id for kind 'mesh'. */
  assetId?: string;
  parentId?: string | null;
  transform: BlenderTransform;
  modifiers?: BlenderModifier[];
  constraints?: BlenderConstraint[];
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

export interface BlenderSceneDocument {
  schemaVersion: 1;
  objects: BlenderObject[];
  assets: Record<string, BlenderAsset>;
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
