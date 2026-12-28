/** Blender editor scene document (docs/plans/blender-editor.md §2).
 * Authoritative copy lives server-side; the panel holds a view model. */

export type Vec3 = [number, number, number];
export type Vec2 = [number, number];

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
  | 'speaker'
  | 'volume'
  | 'pointCloud'
  | 'greasePencil';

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
  shadeSmooth?: boolean | undefined;
  /** Sculpt data (slice 14): per-vertex mask (0 = free, 1 = fully
   * protected), per-face face-set id (0 = none), per-vertex paint
   * colour (linear RGB 0..1). Arrays stay aligned with
   * vertices/faces; sculpt.ts normalises lengths on every operator. */
  sculpt?: {
    mask: number[];
    faceSets: number[];
    colors: Vec3[];
    /** Hidden faces (slice 16 hide operators); viewport skips them. */
    hiddenFaces?: boolean[] | undefined;
    /** Multiresolution stack (slice 15): every subdivision level's
     * geometry + sculpt arrays; the mesh itself mirrors the sculpt
     * level. sculpt-multires.ts owns the operators. */
    multires?: BlenderMultires | undefined;
  };
  /** Paint data (slice 17): vertex groups with per-vertex weights
   * (weight paint; rigging §12 consumes them) plus colour palettes.
   * Vertex colours themselves live in sculpt.colors — one colour
   * attribute serves sculpt paint and vertex paint, as in Blender.
   * Weight arrays stay aligned with vertices; paint.ts normalises
   * lengths on every operator. */
  paint?: BlenderPaintData | undefined;
  /** UV data (slice 20): named UV maps with per-face-corner UVs
   * (uvs[face][corner], aligned with faces), pinned corners, and
   * mesh-level seam edges shared by every map, as in Blender.
   * uv-unwrap.ts owns the operators and normalises alignment. */
  uv?: BlenderUvData | undefined;
  /** Material assignment (slice 21): per-face material slot index,
   * aligned with faces; slots live on the object. materials.ts owns
   * the operators and normalises alignment. */
  faceMaterialIndices?: number[] | undefined;
}

export interface BlenderUvMap {
  name: string;
  /** Per face, per corner UV coordinates. */
  uvs: Vec2[][];
  /** Pinned corners (minimize stretch / unwrap keep them fixed). */
  pinned?: boolean[][] | undefined;
}

export interface BlenderUvData {
  maps: BlenderUvMap[];
  /** Map being edited in the UV editor. */
  activeIndex: number;
  /** Map used for rendering/export (glTF TEXCOORD_0). */
  renderIndex: number;
  /** Seam edges as sorted vertex pairs. */
  seams: Array<[number, number]>;
}

/** Principled BSDF inputs (slice 21, §8): the full Blender 4.x
 * input set as data. Colours are linear RGB 0..1 (emission may
 * exceed via emissionStrength). The shader-node graph that drives
 * these inputs is the next §8 slice; values here are the defaults
 * every unconnected socket carries, exactly as in Blender. */
export interface BlenderPrincipledBsdf {
  baseColor: Vec3;
  metallic: number;
  roughness: number;
  ior: number;
  alpha: number;
  /** Tangent-space normal input; [0.5,0.5,1] is flat. */
  normal: Vec3;
  weight: number;
  diffuseRoughness: number;
  subsurfaceWeight: number;
  subsurfaceRadius: Vec3;
  subsurfaceScale: number;
  subsurfaceAnisotropy: number;
  subsurfaceIor: number;
  specularIorLevel: number;
  specularTint: Vec3;
  anisotropic: number;
  anisotropicRotation: number;
  transmissionWeight: number;
  coatWeight: number;
  coatRoughness: number;
  coatIor: number;
  coatTint: Vec3;
  coatNormal: Vec3;
  sheenWeight: number;
  sheenRoughness: number;
  sheenTint: Vec3;
  emissionColor: Vec3;
  emissionStrength: number;
  thinFilmThickness: number;
  thinFilmIor: number;
}

export type BlenderMaterialBlendMode = 'opaque' | 'alphaClip' | 'alphaBlend' | 'alphaHashed';
export type BlenderMaterialShadowMode = 'opaque' | 'alphaClip' | 'alphaBlend' | 'none';
export type BlenderDisplacementMethod = 'bump' | 'displacement' | 'both';
export type BlenderMaterialPreview = 'sphere' | 'cube' | 'hair' | 'cloth';

/** Shader node graph (slice 22, §8): nodes + links driving the
 * Principled inputs. Socket values are float, linear colour or
 * vector; `props` carries enum/string node properties (math
 * operation, blend type, image name…); colour-ramp stops ride on
 * the node. Engine + catalogue: shader-nodes.ts, evaluation:
 * shader-evaluate.ts (server-side). */
export type BlenderSocketType = 'shader' | 'color' | 'float' | 'vector';
export type BlenderSocketValue = number | Vec3;

export interface BlenderShaderNode {
  id: string;
  type: string;
  name: string;
  x: number;
  y: number;
  muted?: boolean | undefined;
  inputs: Record<string, BlenderSocketValue>;
  props: Record<string, string | number | boolean>;
  stops?: Array<{ position: number; color: Vec3 }> | undefined;
}

export interface BlenderShaderLink {
  id: string;
  fromNode: string;
  fromSocket: string;
  toNode: string;
  toSocket: string;
}

export interface BlenderShaderNodeTree {
  nodes: BlenderShaderNode[];
  links: BlenderShaderLink[];
}

/** Node group interface socket (slice 25, §8): typed, with a
 * default value, tooltip and optional panel grouping, as in
 * Blender's group interface. Shader sockets carry no default. */
export interface BlenderNodeGroupSocket {
  name: string;
  type: BlenderSocketType;
  default?: BlenderSocketValue | undefined;
  tooltip?: string | undefined;
  panel?: string | undefined;
  min?: number | undefined;
  max?: number | undefined;
}

/** Shader node group data-block (slice 25, §8): a reusable tree
 * with a typed interface, instantiated by `group` nodes
 * (`props.groupId`) in material or group trees. The tree holds one
 * `groupInput` and one `groupOutput` node mirroring the interface.
 * Linked groups record their source and refuse edits until made
 * local. Engine: node-groups.ts. */
export interface BlenderNodeGroup {
  id: string;
  name: string;
  description?: string | undefined;
  fakeUser: boolean;
  linked?: { source: string } | undefined;
  interface: { inputs: BlenderNodeGroupSocket[]; outputs: BlenderNodeGroupSocket[] };
  tree: BlenderShaderNodeTree;
}

/** Image data-block (slice 23, §8): generated images compute
 * pixels deterministically from generatedType until painted or
 * uploaded, then materialise as packed RGBA (base64, row-major,
 * top row first, sRGB bytes). External images keep a filepath;
 * packed pixels are the reloadable copy. Engine: images.ts. */
export type BlenderImageSource = 'generated' | 'packed' | 'external';
export type BlenderGeneratedImageType = 'blank' | 'uvGrid' | 'colorGrid';
export type BlenderImageColorSpace = 'sRGB' | 'linear' | 'nonColor' | 'acescg';
export type BlenderImageAlphaMode = 'straight' | 'premultiplied' | 'none';
export type BlenderImageInterpolation = 'linear' | 'closest' | 'cubic' | 'smart';
export type BlenderImageExtension = 'repeat' | 'clip' | 'extend' | 'mirror';

export interface BlenderImage {
  id: string;
  name: string;
  width: number;
  height: number;
  source: BlenderImageSource;
  generatedType: BlenderGeneratedImageType;
  /** Blank generated fill, linear RGBA. */
  generatedColor: [number, number, number, number];
  colorSpace: BlenderImageColorSpace;
  alphaMode: BlenderImageAlphaMode;
  interpolation: BlenderImageInterpolation;
  extension: BlenderImageExtension;
  fakeUser: boolean;
  filepath?: string | undefined;
  /** Packed RGBA bytes, base64; absent while purely generated. */
  pixelsBase64?: string | undefined;
}

/** Texture paint slot (slice 23): one image layer feeding a
 * Principled channel; slots composite in stack order. */
export type BlenderPaintChannel = 'baseColor' | 'roughness' | 'metallic' | 'normal' | 'emission';
export type BlenderPaintBlendMode =
  'mix' | 'multiply' | 'add' | 'subtract' | 'overlay' | 'screen' | 'darken' | 'lighten';

export interface BlenderPaintSlot {
  id: string;
  name: string;
  channel: BlenderPaintChannel;
  imageId: string | null;
  blendMode: BlenderPaintBlendMode;
  opacity: number;
  uvMap: string;
}

/** Material data-block (slice 21): shared by every slot that links
 * it, fake-user keeps it alive with zero users, as in Blender. */
export interface BlenderMaterial {
  id: string;
  name: string;
  useNodes: boolean;
  principled: BlenderPrincipledBsdf;
  blendMode: BlenderMaterialBlendMode;
  shadowMode: BlenderMaterialShadowMode;
  backfaceCulling: boolean;
  transparentShadow: boolean;
  passIndex: number;
  lineArtAlpha: number;
  displacementMethod: BlenderDisplacementMethod;
  displacementMidlevel: number;
  displacementScale: number;
  /** Viewport display colour, #rrggbb (solid shading). */
  viewportColor: string;
  preview: BlenderMaterialPreview;
  fakeUser: boolean;
  /** Shader graph (slice 22); absent = Principled defaults only. */
  nodeTree?: BlenderShaderNodeTree | undefined;
  /** Texture paint layer stack (slice 23). */
  paintSlots?: BlenderPaintSlot[] | undefined;
  activePaintSlot?: number | undefined;
}

/** One material slot on an object; link 'data' shares the slot list
 * semantics of mesh data, 'object' is per-object (Blender link). */
export interface BlenderMaterialSlot {
  materialId: string | null;
  link: 'data' | 'object';
}

export interface BlenderVertexGroup {
  name: string;
  /** Per-vertex weight 0..1, aligned with mesh vertices. */
  weights: number[];
  /** Locked groups refuse weight paint + normalisation changes. */
  locked?: boolean;
}

export interface BlenderPaintPalette {
  name: string;
  colors: Vec3[];
}

export interface BlenderPaintData {
  vertexGroups: BlenderVertexGroup[];
  activeGroup?: string;
  palettes: BlenderPaintPalette[];
}

/** One multires level: full geometry + sculpt arrays at that
 * subdivision depth. Level 0 is the base mesh. */
export interface BlenderMultiresLevel {
  vertices: Vec3[];
  faces: number[][];
  mask: number[];
  faceSets: number[];
  colors: Vec3[];
}

export interface BlenderMultires {
  levels: BlenderMultiresLevel[];
  /** Level the editable mesh mirrors (sculpting happens here). */
  sculptLevel: number;
  /** Viewport preview level (stored; viewport renders sculpt level). */
  previewLevel: number;
  /** Render/export level (stored for the render pipeline). */
  renderLevel: number;
  subdivisionType: 'catmullClark' | 'simple';
}

/** Curve data (slice 7): splines evaluated server-side by
 * evaluate-curve.ts into a tube (bevel depth), an extruded filled
 * profile (extrude depth on a cyclic spline), or a viewport line. */
export type CurveHandleType = 'free' | 'aligned' | 'vector' | 'auto';
export type CurveSplineType = 'bezier' | 'nurbs' | 'poly';

export interface BlenderCurvePoint {
  id?: string | undefined;
  co: Vec3;
  handleLeft?: Vec3 | undefined;
  handleRight?: Vec3 | undefined;
  handleType: CurveHandleType;
  /** Bevel radius multiplier at this point (Alt+S in Blender). */
  radius: number;
  /** Twist of the bevel profile at this point, radians (Ctrl+T). */
  tilt: number;
  /** NURBS weight. */
  weight: number;
}

export interface BlenderSpline {
  id?: string | undefined;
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
  id?: string | undefined;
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
  id?: string | undefined;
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
  /** Node shading (slice 26, §8): Emission/Light Falloff/IES graph
   * into Light Output; absent/false = colour + energy. */
  useNodes?: boolean | undefined;
  nodeTree?: BlenderShaderNodeTree | undefined;
}

/** World mist pass settings (slice 26, §8). */
export type BlenderMistFalloff = 'quadratic' | 'linear' | 'inverseQuadratic';
export interface BlenderWorldMist {
  use: boolean;
  start: number;
  depth: number;
  height: number;
  falloff: BlenderMistFalloff;
}

/** World data-block (slice 26, §8): background colour/strength or a
 * shader graph (Background/Sky/Environment/volume into World
 * Output), mist settings, fake user. Multiple worlds per scene;
 * the document's activeWorldId picks the live one. Engine:
 * worlds.ts. */
export interface BlenderWorld {
  id: string;
  name: string;
  fakeUser: boolean;
  useNodes: boolean;
  /** Background colour, linear RGB. */
  color: Vec3;
  strength: number;
  nodeTree?: BlenderShaderNodeTree | undefined;
  mist: BlenderWorldMist;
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

export type VolumeGridType = 'float' | 'vector' | 'color';
export type VolumeDisplay = 'mesh' | 'wire' | 'bounds' | 'slice';

/** One named scalar/vector/colour grid of a volume (slice 13), the
 * OpenVDB grid equivalent: values are row-major over the volume
 * resolution (index = (z * resY + y) * resX + x), interleaved by
 * component for vector (3) and colour (3) grids. `background` is the
 * value outside the stored domain (OpenVDB background value). */
export interface BlenderVolumeGrid {
  id?: string | undefined;
  name: string;
  type: VolumeGridType;
  background: number;
  values: number[];
}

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
 * contract is docs/plans/blender-geometry-nodes.md. */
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
 * docs/plans/blender-particles.md. */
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
 * by physics.ts; contract docs/plans/blender-physics.md. */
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
 * armature.ts; contract docs/plans/blender-armature.md. Weights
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
  primitive?: PrimitiveKind;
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
  greasePencil?: BlenderGreasePencil | undefined;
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
 * docs/plans/blender-animation.md. */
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
export interface BlenderGreasePencilStroke {
  id: string;
  materialId: string;
  cyclic: boolean;
  capStart: 'round' | 'flat';
  capEnd: 'round' | 'flat';
  selected: boolean;
  fill: boolean;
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
/** Grease Pencil (slice 36, §14): layered keyframed strokes on a
 * greasePencil object; engine grease-pencil.ts, contract
 * docs/plans/blender-grease-pencil.md. */
export type GreasePencilBlendMode = 'regular' | 'multiply' | 'add' | 'subtract' | 'divide';
export type GreasePencilPlacement = 'view' | 'cursor' | 'surface' | 'origin';
export type GreasePencilBrushKind =
  | 'pencil'
  | 'pen'
  | 'ink'
  | 'marker'
  | 'airbrush'
  | 'chalk'
  | 'fill'
  | 'eraserPoint'
  | 'eraserStroke'
  | 'eraserSoft';
export interface GreasePencilPoint {
  co: Vec3;
  radius: number;
  opacity: number;
  /** Point rotation (texture/UV orientation), radians. */
  rotation: number;
  uv: Vec2;
  pressure: number;
  select?: boolean | undefined;
}
export interface GreasePencilStroke {
  id: string;
  materialId: string;
  cyclic: boolean;
  caps: 'round' | 'flat';
  /** Fill stroke: closed region rendered filled, no stroke line. */
  fill: boolean;
  depthOrder: number;
  select?: boolean | undefined;
  points: GreasePencilPoint[];
}
export interface GreasePencilFrame {
  frame: number;
  type: BlenderKeyframeType;
  strokes: GreasePencilStroke[];
}
export interface GreasePencilLayer {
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
export interface BlenderWorkspacePreferences {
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
}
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
export interface BlenderInputPreferences {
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
}
export interface BlenderInput {
  preset: BlenderKeymapPreset;
  bindings: BlenderKeyBinding[];
  modalKeymaps: BlenderModalKeymap[];
  preferences: BlenderInputPreferences;
  palette: string[];
  gammaAwareDisplay: boolean;
  eyedropperSample: string;
  blendMode: GreasePencilBlendMode;
  maskLayerIds: string[];
  invertMask: boolean;
  parentObjectId: string | null;
  parentBone: string;
  useInViewLayer: boolean;
  /** Line-change keyframe tinting in the dopesheet. */
  lineChange: boolean;
  onionSkin: boolean;
  frames: GreasePencilFrame[];
}
export interface GreasePencilMaterial {
  id: string;
  name: string;
  stroke: {
    show: boolean;
    color: Vec3;
    alpha: number;
    style: 'solid' | 'texture' | 'dots' | 'dashes';
    textureId?: string | undefined;
  };
  fill: {
    show: boolean;
    color: Vec3;
    alpha: number;
    style: 'solid' | 'gradient' | 'texture' | 'hatch';
    gradientEnd?: Vec3 | undefined;
    textureId?: string | undefined;
    hatchAngle: number;
    hatchSpacing: number;
  };
  holdout: boolean;
  selfOverlap: boolean;
}
export interface GreasePencilBrush {
  kind: GreasePencilBrushKind;
  radius: number;
  strength: number;
  hardness: number;
  aspect: number;
  angle: number;
  jitter: number;
  stabilizer: number;
  /** Pressure curve exponent: out = in^curve. */
  pressureCurve: number;
  seed: number;
}
export interface BlenderGreasePencil {
  layers: GreasePencilLayer[];
  materials: GreasePencilMaterial[];
  activeLayerId: string;
  activeMaterialId: string;
  drawSettings: {
    placement: GreasePencilPlacement;
    depthOrder: number;
    alignToView: boolean;
    addCaps: boolean;
    /** Auto-merge distance for stroke endpoints; 0 = off. */
    autoMerge: number;
    pinMaterial: boolean;
  };
  onion: {
    use: boolean;
    before: number;
    after: number;
    colorBefore: Vec3;
    colorAfter: Vec3;
    opacity: number;
    ghostTypes: BlenderKeyframeType[];
  };
  clipboard?: GreasePencilStroke[] | undefined;
}

export interface BlenderSceneDocument {
  schemaVersion: 1;
  objects: BlenderObject[];
  assets: Record<string, BlenderAsset>;
  /** Saved brush assets per mode (slice 19); absent on older scenes. */
  brushAssets?: import('./brush-assets').BrushAsset[];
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
