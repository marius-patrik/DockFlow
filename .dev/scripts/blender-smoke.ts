import { activeWorld } from '../../packages/client/src/lib/blender/active-world';
import {
  applyAnimationOperator,
  evaluateAnimation,
} from '../../packages/client/src/lib/blender/animation';
import { applyCurveOperator } from '../../packages/client/src/lib/blender/apply-curve-operator';
import { applyLatticeOperator } from '../../packages/client/src/lib/blender/apply-lattice-operator';
import { applyLightTreeOperator } from '../../packages/client/src/lib/blender/apply-light-tree-operator';
import { applyMeshOperator } from '../../packages/client/src/lib/blender/apply-mesh-operator';
import { applyPaintSlotOperator } from '../../packages/client/src/lib/blender/apply-paint-slot-operator';
import { applyPhysicsOperator } from '../../packages/client/src/lib/blender/apply-physics-operator';
import { applySculptHide } from '../../packages/client/src/lib/blender/apply-sculpt-hide';
import { applySculptMaskBy } from '../../packages/client/src/lib/blender/apply-sculpt-mask-by';
import { applySculptMultiresOperator } from '../../packages/client/src/lib/blender/apply-sculpt-multires-operator';
import { applySculptTrim } from '../../packages/client/src/lib/blender/apply-sculpt-trim';
import { applyShaderNodeOperator } from '../../packages/client/src/lib/blender/apply-shader-node-operator';
import { applySlotOperator } from '../../packages/client/src/lib/blender/apply-slot-operator';
import { applySurfaceOperator } from '../../packages/client/src/lib/blender/apply-surface-operator';
import { applyVolumeOperator } from '../../packages/client/src/lib/blender/apply-volume-operator';
import { applyWorldOperator } from '../../packages/client/src/lib/blender/apply-world-operator';
import {
  applyArmatureOperator,
  evaluateArmature,
} from '../../packages/client/src/lib/blender/armature';
import { assignFacesToSlot } from '../../packages/client/src/lib/blender/assign-faces-to-slot';
import { BAKE_TYPES, bakeObject } from '../../packages/client/src/lib/blender/baking';
import { builtinBrushAssets } from '../../packages/client/src/lib/blender/builtin-brush-assets';
import { cameraFieldOfView } from '../../packages/client/src/lib/blender/camera-field-of-view';
import { curveLength } from '../../packages/client/src/lib/blender/curve-length';
import { defaultCamera } from '../../packages/client/src/lib/blender/default-camera';
import { defaultConstraint } from '../../packages/client/src/lib/blender/default-constraint';
import { defaultCurve } from '../../packages/client/src/lib/blender/default-curve';
import { defaultEmpty } from '../../packages/client/src/lib/blender/default-empty';
import { defaultImage } from '../../packages/client/src/lib/blender/default-image';
import { defaultLattice } from '../../packages/client/src/lib/blender/default-lattice';
import { defaultLight } from '../../packages/client/src/lib/blender/default-light';
import { defaultMaterial } from '../../packages/client/src/lib/blender/default-material';
import { defaultMetaball } from '../../packages/client/src/lib/blender/default-metaball';
import { defaultModifier } from '../../packages/client/src/lib/blender/default-modifier';
import { defaultPointCloud } from '../../packages/client/src/lib/blender/default-point-cloud';
import { defaultShaderTree } from '../../packages/client/src/lib/blender/default-shader-tree';
import { defaultSpeaker } from '../../packages/client/src/lib/blender/default-speaker';
import { defaultSurface } from '../../packages/client/src/lib/blender/default-surface';
import { defaultText } from '../../packages/client/src/lib/blender/default-text';
import { defaultVolume } from '../../packages/client/src/lib/blender/default-volume';
import { emptyHelperSegments } from '../../packages/client/src/lib/blender/empty-helper-segments';
import { evaluateCurveMesh } from '../../packages/client/src/lib/blender/evaluate-curve-mesh';
import { evaluateLight } from '../../packages/client/src/lib/blender/evaluate-light';
import { evaluateMetaballFamilyMesh } from '../../packages/client/src/lib/blender/evaluate-metaball-family-mesh';
import { evaluateModifiers } from '../../packages/client/src/lib/blender/evaluate-modifiers';
import { evaluatePhysics } from '../../packages/client/src/lib/blender/evaluate-physics';
import { evaluatePointCloudMesh } from '../../packages/client/src/lib/blender/evaluate-point-cloud-mesh';
import { evaluateSequencer } from '../../packages/client/src/lib/blender/evaluate-sequencer';
import { evaluateShaderTree } from '../../packages/client/src/lib/blender/evaluate-shader-tree';
import { evaluateSurfaceMesh } from '../../packages/client/src/lib/blender/evaluate-surface-mesh';
import { evaluateTransform } from '../../packages/client/src/lib/blender/evaluate-transform';
import { evaluateVolumeMesh } from '../../packages/client/src/lib/blender/evaluate-volume-mesh';
import { evaluateWorld } from '../../packages/client/src/lib/blender/evaluate-world';
import { exportGltf } from '../../packages/client/src/lib/blender/export-gltf';
import {
  applyGeometryNodeOperator,
  evaluateGeometryGroup,
} from '../../packages/client/src/lib/blender/geometry-nodes';
import {
  applyGreasePencilOperator,
  evaluateGreasePencil,
} from '../../packages/client/src/lib/blender/grease-pencil';
import { importGltfObjects } from '../../packages/client/src/lib/blender/import-gltf-objects';
import {
  evaluateNumericExpression,
  inputReadout,
  normalizeInput,
} from '../../packages/client/src/lib/blender/input';
import { applyInputOperator } from '../../packages/client/src/lib/blender/input-operators';
import { latticeStatistics } from '../../packages/client/src/lib/blender/lattice-statistics';
import { lightIlluminanceAt } from '../../packages/client/src/lib/blender/light-illuminance-at';
import { maskCoverage } from '../../packages/client/src/lib/blender/mask-coverage';
import { materialLibrary } from '../../packages/client/src/lib/blender/material-library';
import { materialPreviewSvg } from '../../packages/client/src/lib/blender/material-preview-svg';
import { materialStatistics } from '../../packages/client/src/lib/blender/material-statistics';
import { meshEdges } from '../../packages/client/src/lib/blender/mesh-operators';
import { meshStatistics } from '../../packages/client/src/lib/blender/mesh-statistics';
import { metaballStatistics } from '../../packages/client/src/lib/blender/metaball-statistics';
import { multiresStatistics } from '../../packages/client/src/lib/blender/multires-statistics';
import {
  applyNodeGroupOperator,
  exportNodeGroup,
  nodeGroupUsers,
} from '../../packages/client/src/lib/blender/node-groups';
import { normalizeBrushAssets } from '../../packages/client/src/lib/blender/normalize-brush-assets';
import { normalizeTracking } from '../../packages/client/src/lib/blender/normalize-tracking';
import {
  applyPaintOperator,
  applyPaintStroke,
  applyVertexGroupOperator,
  defaultPaintBrush,
  paintStatistics,
  samplePaint,
} from '../../packages/client/src/lib/blender/paint';
import { paintTextureStroke } from '../../packages/client/src/lib/blender/paint-texture-stroke';
import { parseGltfJson } from '../../packages/client/src/lib/blender/parse-gltf-json';
import {
  applyParticleOperator,
  evaluateParticleSystem,
} from '../../packages/client/src/lib/blender/particles';
import { applyPerformanceOperator } from '../../packages/client/src/lib/blender/performance-operators';
import { performanceReadout } from '../../packages/client/src/lib/blender/performance-readout';
import { pointCloudStatistics } from '../../packages/client/src/lib/blender/point-cloud-statistics';
import { primitiveMesh } from '../../packages/client/src/lib/blender/primitive-mesh';
import {
  applyRenderOperator,
  evaluateCompositor,
  renderPlan,
} from '../../packages/client/src/lib/blender/rendering';
import { sampleImage } from '../../packages/client/src/lib/blender/sample-image';
import {
  defaultSceneDocument,
  identityTransform,
} from '../../packages/client/src/lib/blender/scene-types';
import {
  normalizeScripting,
  runConsoleLine,
  runScriptText,
  scriptingReadout,
} from '../../packages/client/src/lib/blender/scripting';
import { applyScriptingOperator } from '../../packages/client/src/lib/blender/scripting-operators';
import {
  applySculptFaceSetOperator,
  applySculptFilter,
  applySculptMaskOperator,
  applySculptStroke,
  defaultSculptBrush,
  dynamicTopology,
  sculptStatistics,
  voxelRemesh,
} from '../../packages/client/src/lib/blender/sculpt';
import { applySequencerOperator } from '../../packages/client/src/lib/blender/sequencer-operators';
import { sequencerPlan } from '../../packages/client/src/lib/blender/sequencer-plan';
import { SHADER_NODE_CATALOGUE } from '../../packages/client/src/lib/blender/shader-nodes';
import { shaderPreviewSvg } from '../../packages/client/src/lib/blender/shader-preview-svg';
import { solveReadout } from '../../packages/client/src/lib/blender/solve-readout';
import { speakerGainAt } from '../../packages/client/src/lib/blender/speaker-gain-at';
import { surfaceStatistics } from '../../packages/client/src/lib/blender/surface-statistics';
import { applyTrackingOperator } from '../../packages/client/src/lib/blender/tracking-operators';
import { upsertBrushAsset } from '../../packages/client/src/lib/blender/upsert-brush-asset';
import {
  applyUvEditOperator,
  applyUvMapOperator,
  applyUvSeamOperator,
  unwrapMesh,
  uvLayoutSvg,
  uvStatistics,
} from '../../packages/client/src/lib/blender/uv-unwrap';
import { volumeStatistics } from '../../packages/client/src/lib/blender/volume-statistics';
import {
  normalizeWorkspaces,
  workspacesReadout,
} from '../../packages/client/src/lib/blender/workspaces';
import { applyWorkspacesOperator } from '../../packages/client/src/lib/blender/workspaces-operators';
import { sceneObjectStatistics } from '../../packages/server/src/blender-scene-objects';
import { buildToolRegistry } from '../../packages/server/src/mcp/build-tool-registry';
import { refreshTextMesh } from '../../packages/server/src/refresh-text-mesh';
import { appRouter } from '../../packages/server/src/trpc';

let failures = 0;
const failedLabels: string[] = [];
const check = (label: string, ok: boolean) => {
  console.log(`${ok ? 'ok' : 'FAIL'} ${label}`);
  if (!ok) {
    failures++;
    failedLabels.push(label);
  }
};

const document = defaultSceneDocument();
const gltf = exportGltf(document, 'Scene');
const parsed = parseGltfJson(Buffer.from(gltf, 'utf8')) as {
  nodes: Array<{ name: string; mesh?: number }>;
  meshes: unknown[];
};
check('export produces glTF 2.0 nodes', parsed.nodes.length === 3);
check('export cube has mesh', parsed.nodes[0]?.mesh === 0 && parsed.meshes.length === 1);

let counter = 0;
const objects = importGltfObjects(Buffer.from(gltf, 'utf8'), 'asset-1', () => `id-${counter++}`);
check('import lifts nodes', objects.length === 3 && objects[0]?.kind === 'mesh');
check('import keeps asset link', objects[0]?.assetId === 'asset-1');
check('import camera kind', objects[1]?.kind === 'camera');

// GLB container round-trip.
const json = Buffer.from(gltf, 'utf8');
const padded = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const glb = Buffer.alloc(20 + padded.length);
glb.writeUInt32LE(0x46546c67, 0);
glb.writeUInt32LE(2, 4);
glb.writeUInt32LE(glb.length, 8);
glb.writeUInt32LE(padded.length, 12);
glb.writeUInt32LE(0x4e4f534a, 16);
padded.copy(glb, 20);
check('GLB JSON chunk parses', (parseGltfJson(glb).nodes?.length ?? 0) === 3);

// Slice 2 mesh operators, analytic expectations on the unit cube.
const cube = primitiveMesh('cube');
const cubeStats = meshStatistics(cube);
check(
  'cube mesh 8v/6f volume 1',
  cubeStats.vertices === 8 && cubeStats.faces === 6 && Math.abs(cubeStats.volume - 1) < 1e-9,
);
check('cube manifold', cubeStats.nonManifoldEdges === 0 && cubeStats.looseVertices === 0);
const topFace = cube.faces.findIndex((face) =>
  face.every((v) => (cube.vertices[v] as number[])[2] === 0.5),
);
const extruded = applyMeshOperator(cube, {
  type: 'extrudeFaces',
  faceIndices: [topFace],
  distance: 0.5,
});
const extrudedStats = meshStatistics(extruded);
check(
  'extrude region adds cap+walls, volume 1.5',
  extrudedStats.vertices === 12 &&
    extrudedStats.faces === 10 &&
    Math.abs(extrudedStats.volume - 1.5) < 1e-9 &&
    extrudedStats.nonManifoldEdges === 0,
);
const inset = applyMeshOperator(cube, {
  type: 'insetFaces',
  faceIndices: [topFace],
  thickness: 0.1,
});
check(
  'inset adds ring faces',
  meshStatistics(inset).vertices === 12 && meshStatistics(inset).faces === 10,
);
const subdivided = applyMeshOperator(cube, { type: 'subdivide' });
check(
  'subdivide cube 26v/24f',
  meshStatistics(subdivided).vertices === 26 && meshStatistics(subdivided).faces === 24,
);
const poked = applyMeshOperator(cube, { type: 'pokeFaces', faceIndices: [topFace] });
check('poke fans to triangles', meshStatistics(poked).faces === 9);
const triangulated = applyMeshOperator(cube, { type: 'triangulate' });
check('triangulate cube 12 tris', meshStatistics(triangulated).faces === 12);
const flipped = applyMeshOperator(cube, { type: 'flipNormals' });
const recalculated = applyMeshOperator(flipped, { type: 'recalculateNormals' });
check(
  'recalculate normals restores outward volume',
  Math.abs(meshStatistics(recalculated).volume - 1) < 1e-9,
);
const merged = applyMeshOperator(
  { vertices: [...cube.vertices, ...cube.vertices], faces: cube.faces },
  { type: 'mergeByDistance', threshold: 0.001 },
);
check('merge by distance dedupes', meshStatistics(merged).vertices === 8);
const moved = applyMeshOperator(cube, {
  type: 'transformVertices',
  vertexIndices: [6],
  translation: [0, 0, 1],
  proportionalRadius: 2,
  falloff: 'linear',
});
check(
  'proportional transform moves neighbours partially',
  (moved.vertices[6] as number[])[2] === 1.5 &&
    (moved.vertices[7]! as number[])[2]! > 0.5 &&
    (moved.vertices[7]! as number[])[2]! < 1.5,
);
const plane = primitiveMesh('plane');
const mirrored = applyMeshOperator(
  {
    vertices: plane.vertices.map((v) => [v[0] + 0.5, v[1], v[2]] as [number, number, number]),
    faces: plane.faces,
  },
  { type: 'mirror', axis: 0 },
);
check(
  'mirror plane doubles faces, seam merged',
  meshStatistics(mirrored).faces === 2 && meshStatistics(mirrored).vertices === 6,
);
const bridged = applyMeshOperator(cube, { type: 'bridgeFaces', faceA: 0, faceB: 1 });
check('bridge opposite faces', meshStatistics(bridged).faces === 8);
const deleted = applyMeshOperator(cube, { type: 'deleteFaces', faceIndices: [topFace] });
check('delete face opens mesh', meshStatistics(deleted).faces === 5);
const smoothed = applyMeshOperator(cube, {
  type: 'smoothVertices',
  factor: 0.5,
  repeat: 1,
});
check('smooth shrinks cube', meshStatistics(smoothed).volume < 1);
// Slice 4 bevel + loop cut, analytic expectations.
const bevelled = applyMeshOperator(cube, { type: 'bevelEdges', edges: [[5, 6]], width: 0.1 });
check(
  'bevel single edge 10v/7f manifold volume 0.995',
  meshStatistics(bevelled).vertices === 10 &&
    meshStatistics(bevelled).faces === 7 &&
    meshStatistics(bevelled).nonManifoldEdges === 0 &&
    Math.abs(meshStatistics(bevelled).volume - 0.995) < 1e-9,
);
const bevelledAll = applyMeshOperator(cube, {
  type: 'bevelEdges',
  edges: meshEdges(cube),
  width: 0.1,
  segments: 2,
});
check(
  'bevel all edges segments manifold',
  meshStatistics(bevelledAll).nonManifoldEdges === 0 &&
    meshStatistics(bevelledAll).volume < 1 &&
    meshStatistics(bevelledAll).volume > 0.9,
);
const looped = applyMeshOperator(cube, { type: 'loopCut', edge: [1, 5], cuts: 3 });
check(
  'loop cut x3 20v/18f manifold volume 1',
  meshStatistics(looped).vertices === 20 &&
    meshStatistics(looped).faces === 18 &&
    meshStatistics(looped).nonManifoldEdges === 0 &&
    Math.abs(meshStatistics(looped).volume - 1) < 1e-9,
);
// Slice 5 vertex bevel + bisect + loop-cut options.
const vertexBevelled = applyMeshOperator(cube, {
  type: 'bevelVertices',
  vertexIndices: [6],
  width: 0.1,
  segments: 2,
});
check(
  'vertex bevel manifold, volume between chamfer and cube',
  meshStatistics(vertexBevelled).nonManifoldEdges === 0 &&
    meshStatistics(vertexBevelled).volume > 1 - 0.001 / 6 &&
    meshStatistics(vertexBevelled).volume < 1,
);
const bisected = applyMeshOperator(cube, {
  type: 'bisect',
  point: [0, 0, 0],
  normal: [1, 1, 1],
  clearOuter: true,
});
check(
  'bisect diagonal clear outer fill manifold volume 0.5',
  meshStatistics(bisected).nonManifoldEdges === 0 &&
    Math.abs(meshStatistics(bisected).volume - 0.5) < 1e-9,
);
const evenLooped = applyMeshOperator(cube, {
  type: 'loopCut',
  edge: [1, 5],
  factor: 0.25,
  even: true,
  smoothness: 0.5,
});
check(
  'loop cut even+smoothness manifold',
  meshStatistics(evenLooped).nonManifoldEdges === 0 && meshStatistics(evenLooped).faces === 10,
);
// Slice 6 knife: occluded cut keeps the bottom whole, cut-through
// splits it; both manifold at unit volume.
const knifed = applyMeshOperator(cube, {
  type: 'knifeCut',
  points: [
    [-0.5, 0.5, 0],
    [0.5, 0.5, 0],
  ],
  viewDirection: [0, -1, 0],
});
check(
  'knife occluded 10v/7f manifold volume 1',
  meshStatistics(knifed).vertices === 10 &&
    meshStatistics(knifed).faces === 7 &&
    meshStatistics(knifed).nonManifoldEdges === 0 &&
    Math.abs(meshStatistics(knifed).volume - 1) < 1e-9,
);
const knifedThrough = applyMeshOperator(cube, {
  type: 'knifeCut',
  points: [
    [-0.5, 0.5, 0],
    [0.5, 0.5, 0],
  ],
  viewDirection: [0, -1, 0],
  cutThrough: true,
});
check(
  'knife cut-through 12v/8f manifold volume 1',
  meshStatistics(knifedThrough).vertices === 12 &&
    meshStatistics(knifedThrough).faces === 8 &&
    meshStatistics(knifedThrough).nonManifoldEdges === 0 &&
    Math.abs(meshStatistics(knifedThrough).volume - 1) < 1e-9,
);
// Edited mesh exports through glTF.
const editedDocument = defaultSceneDocument();
const editedCube = editedDocument.objects[0] as (typeof editedDocument.objects)[number];
editedCube.mesh = extruded;
const editedGltf = parseGltfJson(Buffer.from(exportGltf(editedDocument, 'Edited'), 'utf8')) as {
  meshes: unknown[];
};
check('edited mesh exports to glTF', editedGltf.meshes.length === 1);

// Slice 3 modifiers + constraints, analytic expectations.
const arrayed = evaluateModifiers(cube, [
  { ...defaultModifier('array', 'a'), count: 3, offset: [2, 0, 0] } as never,
]);
check(
  'array x3 triples volume/faces',
  meshStatistics(arrayed).faces === 18 && Math.abs(meshStatistics(arrayed).volume - 3) < 1e-9,
);
const subdiv = evaluateModifiers(cube, [
  { ...defaultModifier('subdivision', 's'), levels: 1 } as never,
]);
check(
  'catmull-clark cube 26v/24f smooth',
  meshStatistics(subdiv).vertices === 26 &&
    meshStatistics(subdiv).faces === 24 &&
    subdiv.shadeSmooth === true,
);
const subdiv2 = evaluateModifiers(cube, [
  { ...defaultModifier('subdivision', 's'), levels: 2 } as never,
]);
check(
  'catmull-clark level2 98v/96f',
  meshStatistics(subdiv2).vertices === 98 && meshStatistics(subdiv2).faces === 96,
);
const solid = evaluateModifiers(plane, [
  { ...defaultModifier('solidify', 'so'), thickness: 0.2, offset: 0 } as never,
]);
check(
  'solidify plane closed volume 0.2',
  Math.abs(meshStatistics(solid).volume - 0.2) < 1e-9 &&
    meshStatistics(solid).nonManifoldEdges === 0,
);
const twisted = evaluateModifiers(cube, [defaultModifier('simpleDeform', 't')]);
check(
  'twist moves top vertices',
  twisted.vertices.some((v, i) => Math.abs(v[0] - (cube.vertices[i]! as number[])[0]!) > 0.01),
);
const stackOrder = evaluateModifiers(cube, [
  { ...defaultModifier('array', 'a'), count: 2, offset: [2, 0, 0] } as never,
  defaultModifier('triangulate', 'tr'),
]);
check('stack order array then triangulate 24 tris', meshStatistics(stackOrder).faces === 24);
const muted = evaluateModifiers(cube, [
  { ...defaultModifier('array', 'a'), count: 5, showViewport: false } as never,
]);
check('muted modifier is identity', meshStatistics(muted).faces === 6);
const constraintDoc = defaultSceneDocument();
const cubeObj = constraintDoc.objects[0] as (typeof constraintDoc.objects)[number];
const camObj = constraintDoc.objects[1] as (typeof constraintDoc.objects)[number];
cubeObj.constraints = [{ ...defaultConstraint('copyLocation', 'c1', camObj.id), influence: 0.5 }];
const copied = evaluateTransform(cubeObj, constraintDoc.objects);
check('copy location influence 0.5 lerps', copied.position[0] === 3.5 && copied.position[1] === 3);
cubeObj.constraints = [defaultConstraint('limitLocation', 'c2', null)];
cubeObj.transform.position = [99, 0, 0];
check('limit location clamps', evaluateTransform(cubeObj, constraintDoc.objects).position[0] === 5);
cubeObj.transform.position = [0, 0, 0];
cubeObj.constraints = [defaultConstraint('dampedTrack', 'c3', camObj.id)];
const tracked = evaluateTransform(cubeObj, constraintDoc.objects);
check('damped track rotates toward target', tracked.rotation[1] !== 0);
const modDoc = defaultSceneDocument();
(modDoc.objects[0] as (typeof modDoc.objects)[number]).modifiers = [
  { ...defaultModifier('array', 'a'), count: 2, offset: [2, 0, 0] } as never,
];
const modGltf = parseGltfJson(Buffer.from(exportGltf(modDoc, 'Mod'), 'utf8')) as {
  accessors: Array<{ count: number }>;
};
check('export applies modifiers (48 flat verts)', modGltf.accessors[0]?.count === 48);

// Slice 7 curves: bevelled circle tube, extruded profile, operators,
// and glTF export of the evaluated curve mesh.
const circle = defaultCurve('circle');
const circleTube = evaluateCurveMesh(circle);
check(
  'curve circle tube manifold with volume',
  circleTube !== null &&
    meshStatistics(circleTube).nonManifoldEdges === 0 &&
    meshStatistics(circleTube).volume > 0,
);
const bezier = defaultCurve('bezier');
check('curve bezier length 2', Math.abs(curveLength(bezier) - 2) < 1e-9);
const curveSubdivided = applyCurveOperator(circle, { type: 'subdivide', splineIndex: 0 });
check('curve subdivide doubles points', curveSubdivided.splines[0]?.points.length === 8);
const curveDoc = defaultSceneDocument();
curveDoc.objects.push({
  id: 'curve-1',
  name: 'Circle',
  kind: 'curve',
  curve: circle,
  transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
  color: '#8a8f98',
  visible: true,
});
const curveGltf = parseGltfJson(Buffer.from(exportGltf(curveDoc, 'Curve'), 'utf8')) as {
  nodes: Array<{ name: string; mesh?: number }>;
  meshes: unknown[];
};
check(
  'export evaluates curve to mesh',
  curveGltf.nodes.find((node) => node.name === 'Circle')?.mesh !== undefined &&
    curveGltf.meshes.length === 2,
);

// Slice 8 metaballs: family sharing (Mball + Mball.001 one surface),
// analytic ball volume, glTF export of the basis only.
const mballDoc = defaultSceneDocument();
const mballBasis = {
  id: 'mball-1',
  name: 'Mball',
  kind: 'metaball' as const,
  metaball: { ...defaultMetaball(), resolution: 0.06, renderResolution: 0.06 },
  transform: {
    position: [0, 0, 0] as [number, number, number],
    rotation: [0, 0, 0] as [number, number, number],
    scale: [1, 1, 1] as [number, number, number],
  },
  color: '#8a8f98',
  visible: true,
};
const mballMember = {
  ...mballBasis,
  id: 'mball-2',
  name: 'Mball.001',
  transform: { ...mballBasis.transform, position: [0.7, 0, 0] as [number, number, number] },
};
mballDoc.objects.push(mballBasis, mballMember);
const familyMesh = evaluateMetaballFamilyMesh(mballDoc, mballBasis);
check(
  'metaball family surface manifold with volume',
  familyMesh !== null &&
    meshStatistics(familyMesh).nonManifoldEdges === 0 &&
    meshStatistics(familyMesh).volume > 0.5,
);
check(
  'metaball non-basis member has no own surface',
  evaluateMetaballFamilyMesh(mballDoc, mballMember) === null,
);
const analyticRadius = Math.sqrt(1 - Math.sqrt(0.6));
const analyticVolume = (4 / 3) * Math.PI * analyticRadius ** 3;
check(
  'metaball ball volume matches analytic isosurface',
  Math.abs(metaballStatistics({ ...defaultMetaball(), resolution: 0.05 }).volume - analyticVolume) /
    analyticVolume <
    0.08,
);
const mballGltf = parseGltfJson(Buffer.from(exportGltf(mballDoc, 'Mball'), 'utf8')) as {
  nodes: Array<{ name: string; mesh?: number }>;
  meshes: unknown[];
};
check(
  'export evaluates metaball family basis only',
  mballGltf.nodes.find((node) => node.name === 'Mball')?.mesh !== undefined &&
    mballGltf.nodes.find((node) => node.name === 'Mball.001')?.mesh === undefined,
);

// Slice 9 text: real HarfBuzz shaping (incl. CS/SK diacritics),
// extruded manifold mesh cached on the object, glTF export.
const textDoc = defaultSceneDocument();
const textObject = {
  id: 'text-1',
  name: 'Text',
  kind: 'text' as const,
  text: { ...defaultText('Příliš žluťoučký kůň'), extrudeDepth: 0.1, bevelDepth: 0.01 },
  transform: {
    position: [0, 0, 0] as [number, number, number],
    rotation: [0, 0, 0] as [number, number, number],
    scale: [1, 1, 1] as [number, number, number],
  },
  color: '#8a8f98',
  visible: true,
};
textDoc.objects.push(textObject);
await refreshTextMesh(textDoc, textObject);
const textMesh = (textObject as { mesh?: ReturnType<typeof primitiveMesh> }).mesh;
check(
  'text shapes diacritics to a manifold extruded mesh',
  textMesh !== undefined &&
    textMesh.faces.length > 100 &&
    meshStatistics(textMesh).volume > 0 &&
    meshStatistics(textMesh).nonManifoldEdges === 0,
);
const textGltf = parseGltfJson(Buffer.from(exportGltf(textDoc, 'Text'), 'utf8')) as {
  nodes: Array<{ name: string; mesh?: number }>;
};
check(
  'export includes evaluated text mesh',
  textGltf.nodes.find((node) => node.name === 'Text')?.mesh !== undefined,
);

// Slice 10 NURBS surfaces: presets, cyclic seam wrap, operators, glTF.
const torusStats = surfaceStatistics(defaultSurface('torus'));
check(
  'surface torus closed both directions, analytic area',
  torusStats.closedU &&
    torusStats.closedV &&
    Math.abs(torusStats.area - 4 * Math.PI * Math.PI * 1.2 * 0.45) < 1,
);
const cylinderMesh = evaluateSurfaceMesh(defaultSurface('cylinder'));
check(
  'surface cylinder seam wraps without duplicated vertices',
  cylinderMesh !== null &&
    cylinderMesh.vertices.length === 48 * 7 &&
    cylinderMesh.faces.length === 48 * 6,
);
check(
  'surface extrude + subdivide grow the net',
  applySurfaceOperator(defaultSurface('patch'), { type: 'extrude', axis: 'v' }).pointsV === 5 &&
    applySurfaceOperator(defaultSurface('patch'), { type: 'subdivide', axis: 'u' }).pointsU === 7,
);
const surfaceDoc = defaultSceneDocument();
surfaceDoc.objects.push({
  id: 'surface-1',
  name: 'Surface Torus',
  kind: 'surface' as const,
  surface: defaultSurface('torus'),
  transform: {
    position: [0, 0, 0] as [number, number, number],
    rotation: [0, 0, 0] as [number, number, number],
    scale: [1, 1, 1] as [number, number, number],
  },
  color: '#8a8f98',
  visible: true,
});
const surfaceGltf = parseGltfJson(Buffer.from(exportGltf(surfaceDoc, 'Surface'), 'utf8')) as {
  nodes: Array<{ name: string; mesh?: number }>;
};
check(
  'export includes evaluated surface mesh',
  surfaceGltf.nodes.find((node) => node.name === 'Surface Torus')?.mesh !== undefined,
);

// Slice 11 lattice: deform modifier, outside flag, glTF export applied.
const latticeDoc = defaultSceneDocument();
let latticeData = defaultLattice();
for (const axis of ['u', 'v', 'w'] as const) {
  latticeData = applyLatticeOperator(latticeData, {
    type: 'setInterpolation',
    axis,
    interpolation: 'linear',
  });
}
latticeData = {
  ...latticeData,
  points: latticeData.points.map(
    (point) => [point[0] * 2, point[1], point[2]] as [number, number, number],
  ),
};
const latticeObject = {
  id: 'lattice-1',
  name: 'Lattice',
  kind: 'lattice' as const,
  lattice: latticeData,
  transform: {
    position: [0, 1, 0] as [number, number, number],
    rotation: [0, 0, 0] as [number, number, number],
    scale: [1, 1, 1] as [number, number, number],
  },
  color: '#8a8f98',
  visible: true,
};
latticeDoc.objects.push(latticeObject);
const latticeCube = latticeDoc.objects.find((object) => object.id === 'cube') as NonNullable<
  (typeof latticeDoc.objects)[number]
>;
latticeCube.modifiers = [
  {
    id: 'lat-mod',
    name: 'Lattice',
    showViewport: true,
    showRender: true,
    type: 'lattice',
    latticeId: 'lattice-1',
    strength: 1,
  },
];
const latticeDeformed = evaluateModifiers(primitiveMesh('cube'), latticeCube.modifiers, {
  object: latticeCube,
  objects: latticeDoc.objects,
});
check(
  'lattice modifier doubles cube X extent',
  latticeDeformed.vertices.every((vertex) => Math.abs(Math.abs(vertex[0]) - 1) < 1e-9),
);
check(
  'lattice statistics report displacement',
  latticeStatistics(latticeData).maxDisplacement > 0.49,
);
const latticeGltf = parseGltfJson(Buffer.from(exportGltf(latticeDoc, 'Lattice'), 'utf8')) as {
  nodes: Array<{ name: string; mesh?: number }>;
  accessors: Array<{ min?: number[]; max?: number[] }>;
};
check(
  'export applies lattice deformation and skips the lattice object',
  latticeGltf.nodes.find((node) => node.name === 'Cube')?.mesh !== undefined &&
    latticeGltf.nodes.find((node) => node.name === 'Lattice')?.mesh === undefined &&
    latticeGltf.accessors.some(
      (accessor) => accessor.max !== undefined && Math.abs((accessor.max[0] as number) - 1) < 1e-6,
    ),
);

// Slice 12: empty/light/camera/speaker objects.
const sceneObjectsDoc = defaultSceneDocument();
sceneObjectsDoc.objects.push(
  {
    id: 'empty-1',
    name: 'Empty',
    kind: 'empty',
    empty: { ...defaultEmpty('arrows'), displaySize: 2 },
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    color: '#ffffff',
    visible: true,
  },
  {
    id: 'spot-1',
    name: 'Spot',
    kind: 'light',
    light: { ...defaultLight('spot'), spotSize: Math.PI / 3, spotBlend: 0.25 },
    transform: { position: [0, 5, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    color: '#ffffff',
    visible: true,
  },
  {
    id: 'area-1',
    name: 'Area',
    kind: 'light',
    light: defaultLight('area'),
    transform: { position: [2, 3, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    color: '#ffffff',
    visible: true,
  },
  {
    id: 'speaker-1',
    name: 'Speaker',
    kind: 'speaker',
    speaker: defaultSpeaker(),
    transform: { position: [1, 1, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    color: '#ffffff',
    visible: true,
  },
);
check(
  'empty arrows helper spans display size',
  Math.max(...emptyHelperSegments(sceneObjectsDoc.objects[3]?.empty ?? defaultEmpty()).flat()) ===
    2,
);
check(
  'camera FOV from 50mm lens',
  Math.abs((cameraFieldOfView(defaultCamera()).horizontal * 180) / Math.PI - 39.6) < 0.1,
);
check(
  'point light illuminance inverse-square',
  Math.abs(lightIlluminanceAt(defaultLight('point'), 2) - 1000 / (16 * Math.PI)) < 1e-9,
);
check(
  'speaker gain halves at double distance',
  Math.abs(speakerGainAt(defaultSpeaker(), 2) - 0.5) < 1e-9,
);
check(
  'scene object statistics readouts',
  sceneObjectStatistics(sceneObjectsDoc.objects[4] as never).illuminanceAt1m !== undefined &&
    sceneObjectStatistics(sceneObjectsDoc.objects[6] as never).gainAt1m === 1,
);
const sceneObjectsGltf = parseGltfJson(
  Buffer.from(exportGltf(sceneObjectsDoc, 'SceneObjects'), 'utf8'),
) as {
  cameras: Array<{ perspective?: { yfov: number } }>;
  extensions?: { KHR_lights_punctual: { lights: Array<{ type: string; spot?: unknown }> } };
  nodes: Array<{ name: string; extensions?: unknown; extras?: Record<string, unknown> }>;
};
check(
  'export camera carries lens FOV and clip',
  Math.abs(((sceneObjectsGltf.cameras[0]?.perspective?.yfov ?? 0) * 180) / Math.PI - 22.9) < 0.5,
);
check(
  'export punctual lights (point + spot, area in extras)',
  sceneObjectsGltf.extensions?.KHR_lights_punctual.lights.length === 2 &&
    sceneObjectsGltf.extensions.KHR_lights_punctual.lights.some(
      (light) => light.type === 'spot' && light.spot !== undefined,
    ) &&
    sceneObjectsGltf.nodes.find((node) => node.name === 'Area')?.extras?.dockflowAreaLight !==
      undefined &&
    sceneObjectsGltf.nodes.find((node) => node.name === 'Speaker')?.extras?.dockflowSpeaker !==
      undefined,
);

// Slice 13: volume + point cloud objects.
const volumeDoc = defaultSceneDocument();
volumeDoc.objects.push(
  {
    id: 'volume-1',
    name: 'Volume',
    kind: 'volume',
    volume: defaultVolume('fog'),
    transform: { position: [0, 1, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    color: '#cfd8e3',
    visible: true,
  },
  {
    id: 'cloud-1',
    name: 'Point Cloud',
    kind: 'pointCloud',
    pointCloud: defaultPointCloud('sphere'),
    transform: { position: [3, 1, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    color: '#ffffff',
    visible: true,
  },
);
check(
  'fog volume thresholds to exact domain box volume',
  Math.abs(meshStatistics(evaluateVolumeMesh(defaultVolume('fog')) as never).volume - 8) < 1e-6,
);
check(
  'smoke volume centroid at origin with temperature grid',
  Math.abs(volumeStatistics(defaultVolume('smoke')).centroid?.[0] ?? 9) < 1e-6 &&
    defaultVolume('smoke').grids.some((grid) => grid.name === 'temperature'),
);
check(
  'volume paint operator raises density',
  volumeStatistics(
    applyVolumeOperator(defaultVolume('empty'), {
      type: 'paintSphere',
      grid: 'density',
      centre: [0, 0, 0],
      radius: 0.5,
      value: 1,
      mode: 'add',
    }),
  ).maxDensity > 0.9,
);
check(
  'point cloud sphere shell + attributes',
  pointCloudStatistics(defaultPointCloud('sphere')).pointCount === 500 &&
    pointCloudStatistics(defaultPointCloud('sphere')).attributes.length === 2 &&
    evaluatePointCloudMesh(defaultPointCloud('sphere'))?.faces.length === 4000,
);
const volumeGltf = parseGltfJson(Buffer.from(exportGltf(volumeDoc, 'Volume'), 'utf8')) as {
  meshes: Array<{ primitives: Array<{ mode?: number; attributes: Record<string, number> }> }>;
  nodes: Array<{ name: string; mesh?: number; extras?: Record<string, unknown> }>;
};
check(
  'export volume threshold mesh + shader extras',
  volumeGltf.nodes.find((node) => node.name === 'Volume')?.mesh !== undefined &&
    volumeGltf.nodes.find((node) => node.name === 'Volume')?.extras?.dockflowVolume !== undefined,
);
check(
  'export point cloud as POINTS with COLOR_0 + attribute extras',
  volumeGltf.meshes.some(
    (mesh) =>
      mesh.primitives[0]?.mode === 0 && mesh.primitives[0]?.attributes.COLOR_0 !== undefined,
  ) &&
    volumeGltf.nodes.find((node) => node.name === 'Point Cloud')?.extras?.dockflowPointCloud !==
      undefined,
);

// Sculpt mode (slice 14): draw stroke, mask protection, face sets,
// filter, voxel remesh manifold, dyntopo refinement.
const sculptBase = primitiveMesh('sphere');
const sculpted = applySculptStroke(
  sculptBase,
  { ...defaultSculptBrush(), radius: 0.3, strength: 1, spacing: 0.5 },
  [
    { co: [0, 0.5, 0], normal: [0, 1, 0], pressure: 1 },
    { co: [0.2, 0.45, 0], normal: [0.4, 0.9, 0], pressure: 1 },
  ],
);
check(
  'sculpt draw stroke raises surface',
  Math.max(...sculpted.vertices.map((v) => v[1])) >
    Math.max(...sculptBase.vertices.map((v) => v[1])),
);
const sculptMasked = applySculptMaskOperator(sculpted, 'fill');
const sculptProtected = applySculptStroke(
  sculptMasked,
  { ...defaultSculptBrush(), radius: 0.3, strength: 1, spacing: 1 },
  [{ co: [0, 0.5, 0], normal: [0, 1, 0], pressure: 1 }],
);
check(
  'sculpt mask protects vertices',
  sculptProtected.vertices.every(
    (v, i) => v[1] === (sculptMasked.vertices[i] as [number, number, number])[1],
  ),
);
check(
  'sculpt face sets by normals + statistics',
  sculptStatistics(applySculptFaceSetOperator(primitiveMesh('cube'), 'byNormals')).faceSetCount ===
    6,
);
check(
  'sculpt inflate filter grows volume',
  meshStatistics(applySculptFilter(sculptBase, 'inflate', 1, 3)).volume >
    meshStatistics(sculptBase).volume,
);
const sculptVoxel = voxelRemesh(primitiveMesh('cube'), 0.25);
check(
  'voxel remesh manifold box',
  meshStatistics(sculptVoxel).nonManifoldEdges === 0 &&
    Math.abs(meshStatistics(sculptVoxel).volume - 1) < 1e-6,
);
const sculptDyntopo = dynamicTopology(primitiveMesh('cube'), [0, 0, 0], 0, 0.6);
check(
  'dyntopo refines and stays manifold',
  sculptDyntopo.vertices.length > 8 && meshStatistics(sculptDyntopo).nonManifoldEdges === 0,
);

// Multiresolution (slice 15): subdivide, sculpt high, reshape, rebuild.
let multiresMesh = applySculptMultiresOperator(primitiveMesh('cube'), 'subdivide');
multiresMesh = applySculptMultiresOperator(multiresMesh, 'subdivide');
check(
  'multires cube levels 8-26-98',
  multiresStatistics(multiresMesh)
    .levels.map((l) => l.vertices)
    .join(',') === '8,26,98',
);
multiresMesh = applySculptStroke(
  multiresMesh,
  { ...defaultSculptBrush(), radius: 0.8, strength: 1, spacing: 1 },
  [{ co: [0, 0.5, 0], normal: [0, 1, 0], pressure: 1 }],
);
const multiresTop = Math.max(...multiresMesh.vertices.map((v) => v[1]));
multiresMesh = applySculptMultiresOperator(multiresMesh, 'reshape');
check(
  'multires reshape preserves sculpted top',
  Math.abs(Math.max(...multiresMesh.vertices.map((v) => v[1])) - multiresTop) < 1e-6,
);
const multiresBare = {
  vertices: multiresMesh.vertices,
  faces: multiresMesh.faces,
  sculpt: {
    mask: multiresMesh.sculpt?.mask ?? [],
    faceSets: multiresMesh.sculpt?.faceSets ?? [],
    colors: multiresMesh.sculpt?.colors ?? [],
  },
};
check(
  'multires rebuild subdivisions from bare top level',
  multiresStatistics(applySculptMultiresOperator(multiresBare, 'rebuildSubdivisions'))
    .levels.map((l) => l.vertices)
    .join(',') === '8,26,98',
);

// Advanced sculpt (slice 16): elastic/pose/cloth brushes, radial
// symmetry, mask-by, hide, trim.
const advancedBrush = { ...defaultSculptBrush(), radius: 2, strength: 1, spacing: 10 };
const poseMesh = applySculptStroke(
  primitiveMesh('cube'),
  { ...advancedBrush, type: 'pose' as const, poseMode: 'scale' as const },
  [{ co: [0, 0.5, 0], normal: [0, 1, 0], pressure: 1, delta: [0.2, 0, 0] }],
);
check(
  'pose scale brush expands cube',
  Math.max(...poseMesh.vertices.map((v) => Math.abs(v[0]))) > 0.5,
);
const clothMesh = applySculptFilter(primitiveMesh('sphere'), 'cloth', 1, 3, 1, { gravity: 2 });
check(
  'cloth filter gravity lowers sphere',
  clothMesh.vertices.reduce((sum, v) => sum + v[1], 0) <
    primitiveMesh('sphere').vertices.reduce((sum, v) => sum + v[1], 0),
);
const maskByMesh = applySculptMaskBy(
  applySculptFaceSetOperator(primitiveMesh('cube'), 'byNormals'),
  'byFaceSet',
  { faceSetId: 1 },
);
check(
  'mask by face set + hide + trim',
  (maskByMesh.sculpt?.mask ?? []).filter((m) => m === 1).length === 4 &&
    sculptStatistics(applySculptHide(maskByMesh, 'hideFaceSet', { faceSetId: 1 })).hiddenFaces ===
      1 &&
    applySculptTrim(primitiveMesh('cube'), 'box', { min: [-1, 0.4, -1], max: [1, 1, 1] }).faces
      .length === 5,
);

// Slice 17: vertex/weight paint.
const paintDab = {
  co: [0, 1, 0] as [number, number, number],
  normal: [0, 1, 0] as [number, number, number],
  pressure: 1,
};
const vertexPainted = applyPaintStroke(
  primitiveMesh('cube'),
  { ...defaultPaintBrush(), radius: 2, strength: 1, falloff: 'constant', color: [1, 0, 0] },
  [paintDab],
);
check(
  'vertex paint stroke + sample',
  paintStatistics(vertexPainted).paintedVertices === vertexPainted.vertices.length &&
    samplePaint(vertexPainted, [0, 1, 0]).color[1] < 0.1,
);
let weightPainted = applyPaintOperator(primitiveMesh('cube'), 'assignWeight', {
  group: 'Arm.L',
  weight: 0.5,
});
weightPainted = applyPaintStroke(
  weightPainted,
  {
    ...defaultPaintBrush(),
    mode: 'weight',
    group: 'Arm.L',
    weight: 1,
    radius: 2,
    strength: 1,
    falloff: 'constant',
  },
  [paintDab],
);
weightPainted = applyPaintOperator(weightPainted, 'mirrorWeights', { group: 'Arm.L' });
weightPainted = applyVertexGroupOperator(weightPainted, 'lock', { name: 'Arm.R' });
check(
  'weight paint + mirror .L/.R + lock + statistics',
  paintStatistics(weightPainted).groups.length === 2 &&
    paintStatistics(weightPainted).groups.every((g) => g.maxWeight === 1) &&
    paintStatistics(weightPainted).groups.find((g) => g.name === 'Arm.R')?.locked === true,
);

// Slice 18: stroke methods, simplify/topology/plane brushes,
// region mask/hide, face-set completion.
const strokeBrush = { ...defaultSculptBrush(), radius: 1, strength: 1, spacing: 0.1 };
const airbrushMesh = applySculptStroke(
  primitiveMesh('cube'),
  { ...strokeBrush, type: 'draw' as const, strokeMethod: 'airbrush' as const },
  [
    { co: [0, 0.5, 0], normal: [0, 1, 0], pressure: 1, time: 0 },
    { co: [0, 0.5, 0], normal: [0, 1, 0], pressure: 1, time: 950 },
  ],
);
const topologyMesh = applySculptStroke(
  primitiveMesh('cube'),
  { ...strokeBrush, type: 'topology' as const, radius: 2, detailSize: 0.3 },
  [{ co: [0, 0.5, 0], normal: [0, 1, 0], pressure: 1 }],
);
const simplifyMesh = applySculptStroke(
  topologyMesh,
  { ...strokeBrush, type: 'simplify' as const, radius: 2, detailSize: 0.35 },
  [{ co: [0, 0.5, 0], normal: [0, 1, 0], pressure: 1 }],
);
check(
  'airbrush accumulates + topology splits + simplify collapses',
  Math.max(...airbrushMesh.vertices.map((v) => v[1])) > 0.5 &&
    topologyMesh.vertices.length > 8 &&
    simplifyMesh.vertices.length < topologyMesh.vertices.length &&
    simplifyMesh.sculpt?.mask.length === simplifyMesh.vertices.length,
);
const lassoSquare: Array<[number, number, number]> = [
  [-0.6, 0.6, 0],
  [0.1, 0.6, 0],
  [0.1, -0.6, 0],
  [-0.6, -0.6, 0],
];
check(
  'box/lasso mask + lasso hide + sharp-edge face sets + hide others',
  (applySculptMaskBy(primitiveMesh('cube'), 'box').sculpt?.mask ?? []).filter((m) => m === 1)
    .length === 4 &&
    (
      applySculptMaskBy(primitiveMesh('cube'), 'lasso', {
        polygon: lassoSquare,
        normal: [0, 0, 1],
      }).sculpt?.mask ?? []
    ).some((m) => m === 1) &&
    sculptStatistics(
      applySculptHide(primitiveMesh('cube'), 'hideLasso', {
        polygon: lassoSquare,
        normal: [0, 0, 1],
      }),
    ).hiddenFaces > 0 &&
    sculptStatistics(
      applySculptFaceSetOperator(primitiveMesh('cube'), 'bySharpEdges', { angleDegrees: 30 }),
    ).faceSetCount === 6 &&
    sculptStatistics(
      applySculptHide(
        applySculptFaceSetOperator(primitiveMesh('cube'), 'byNormals'),
        'hideOtherFaceSets',
        { faceSetId: 1 },
      ),
    ).hiddenFaces === 5,
);

// Brush assets + texture mask (slice 19).
const texturedStroke = applySculptStroke(
  primitiveMesh('cube'),
  {
    ...defaultSculptBrush(),
    radius: 0.8,
    strength: 1,
    spacing: 1,
    texture: {
      kind: 'noise',
      mapping: '3d',
      scale: 6,
      rotation: 0,
      offset: [0, 0],
      strength: 0.85,
      invert: false,
    },
  },
  [{ co: [0, 0.5, 0], normal: [0, 1, 0], pressure: 1 }],
);
const savedAssets = upsertBrushAsset([], {
  id: 'asset:smoke',
  name: 'Smoke Clay',
  mode: 'sculpt',
  sculptBrush: defaultSculptBrush(),
});
check(
  'texture-masked stroke + brush assets round-trip',
  Math.max(...texturedStroke.vertices.map((v) => v[1])) > 0.5 &&
    builtinBrushAssets().length >= 7 &&
    normalizeBrushAssets(savedAssets)[0]?.name === 'Smoke Clay',
);

// UV unwrapping (slice 20).
let uvMesh = applyUvSeamOperator(primitiveMesh('cube'), 'fromSharp', { angleLimitDeg: 30 });
uvMesh = unwrapMesh(uvMesh, 'unwrap');
uvMesh = applyUvMapOperator(uvMesh, 'add', { name: 'Lightmap' });
uvMesh = unwrapMesh(uvMesh, 'lightmap');
uvMesh = applyUvEditOperator(uvMesh, 'averageIslandScale');
const uvStats = uvStatistics(uvMesh);
const uvDoc = defaultSceneDocument();
uvDoc.objects = [
  {
    id: 'uv-cube',
    name: 'UV Cube',
    kind: 'mesh',
    mesh: uvMesh,
    transform: identityTransform(),
    color: '#ffffff',
    visible: true,
  },
];
const uvGltf = JSON.parse(exportGltf(uvDoc, 'uv-smoke')) as {
  meshes: Array<{ primitives: Array<{ attributes: Record<string, number> }> }>;
};
check(
  'uv unwrap + maps + glTF TEXCOORD_0 + layout svg',
  uvStats.islandCount === 6 &&
    uvStats.maps.length === 2 &&
    uvStats.seamCount === 12 &&
    uvGltf.meshes[0]?.primitives[0]?.attributes.TEXCOORD_0 !== undefined &&
    uvLayoutSvg(uvMesh).includes('<polygon'),
);

// Materials (slice 21).
const materialDoc = defaultSceneDocument();
const materialCube = {
  id: 'mat-cube',
  name: 'Material Cube',
  kind: 'mesh' as const,
  mesh: primitiveMesh('cube'),
  transform: identityTransform(),
  color: '#ffffff',
  visible: true,
};
materialDoc.objects = [materialCube];
materialDoc.materials = [
  defaultMaterial('red', 'Red'),
  defaultMaterial('glass', 'Glass', {
    blendMode: 'alphaBlend',
    principled: {
      ...defaultMaterial('x', 'x').principled,
      transmissionWeight: 1,
    },
  }),
];
applySlotOperator(materialDoc, materialCube, 'add', { materialId: 'red' });
applySlotOperator(materialDoc, materialCube, 'add', { materialId: 'glass' });
assignFacesToSlot(materialCube, 1, [0, 1]);
const materialStats = materialStatistics(materialDoc);
const materialGltf = JSON.parse(exportGltf(materialDoc, 'material-smoke')) as {
  materials: Array<{ name: string; extensions?: Record<string, unknown> }>;
  meshes: Array<{ primitives: unknown[] }>;
};
check(
  'materials slots + face assignment + glTF primitives/extensions + preview',
  materialLibrary().length >= 12 &&
    materialStats.materials.find((m) => m.id === 'glass')?.faces === 2 &&
    materialGltf.meshes[0]?.primitives.length === 2 &&
    materialGltf.materials.some(
      (m) => m.name === 'Glass' && m.extensions?.KHR_materials_transmission !== undefined,
    ) &&
    materialPreviewSvg(materialDoc.materials[0] as never).includes('<svg'),
);

// Shader nodes (slice 22).
const shaderMaterial = defaultMaterial('shader', 'Shader');
shaderMaterial.nodeTree = defaultShaderTree(shaderMaterial);
applyShaderNodeOperator(shaderMaterial, 'add', { nodeType: 'noiseTexture' });
const noiseNode = shaderMaterial.nodeTree.nodes.find((n) => n.type === 'noiseTexture');
const principledNode = shaderMaterial.nodeTree.nodes.find((n) => n.type === 'principled');
applyShaderNodeOperator(shaderMaterial, 'link', {
  link: {
    fromNode: noiseNode?.id as string,
    fromSocket: 'Color',
    toNode: principledNode?.id as string,
    toSocket: 'Base Color',
  },
});
const shaderEvalA = evaluateShaderTree(shaderMaterial, { uv: [0.1, 0.2] });
const shaderEvalB = evaluateShaderTree(shaderMaterial, { uv: [0.8, 0.9] });
check(
  'shader nodes catalogue + graph evaluation + preview',
  SHADER_NODE_CATALOGUE.length >= 60 &&
    shaderEvalA.nodeCount === 3 &&
    JSON.stringify(shaderEvalA.principled.baseColor) !==
      JSON.stringify(shaderEvalB.principled.baseColor) &&
    shaderPreviewSvg(shaderMaterial, 64, 8).includes('<rect'),
);

// Images + texture paint (slice 23).
materialDoc.images = [
  defaultImage('paint-img', 'Paint', { width: 64, height: 64, generatedType: 'uvGrid' }),
];
const paintMaterial = materialDoc.materials?.[0] as NonNullable<
  (typeof materialDoc.materials)[number]
>;
applyPaintSlotOperator(materialDoc, paintMaterial, 'add', {
  slot: { channel: 'baseColor', imageId: 'paint-img' },
  newId: 'smoke-slot',
});
const paintImage = materialDoc.images[0] as NonNullable<(typeof materialDoc.images)[number]>;
const touched = paintTextureStroke(paintImage, {
  points: [[0.5, 0.5]],
  radius: 0.1,
  color: [1, 0, 0],
  strength: 1,
  blendMode: 'mix',
  falloff: 0,
});
const paintGltf = JSON.parse(exportGltf(materialDoc, 'paint-smoke')) as {
  images?: Array<{ mimeType: string }>;
  materials: Array<{ pbrMetallicRoughness: { baseColorTexture?: unknown } }>;
};
check(
  'image data-blocks + paint slot + stroke + glTF texture',
  touched > 50 &&
    paintImage.pixelsBase64 !== undefined &&
    sampleImage(paintImage, [0.5, 0.5], { interpolation: 'closest' }).color[0] > 0.9 &&
    paintGltf.images?.[0]?.mimeType === 'image/png' &&
    paintGltf.materials.some((m) => m.pbrMetallicRoughness.baseColorTexture !== undefined),
);

// Baking (slice 24): every bake type rasterises the material cube.
const bakeResults = BAKE_TYPES.map((type) =>
  bakeObject(materialDoc, 'mat-cube', { type, width: 32, height: 32, margin: 2 }),
);
check(
  'baking all types + coverage + data colour space',
  bakeResults.length === 14 &&
    bakeResults.every((result) => result.coverage > 0.05 && result.texelsWritten > 50) &&
    bakeResults.find((result) => result.type === 'ao')?.colorSpace === 'nonColor' &&
    bakeResults.find((result) => result.type === 'combined')?.colorSpace === 'sRGB',
);

// Node groups (slice 25): group the noise node, evaluate through
// the instance, export/import the asset.
materialDoc.materials = [...(materialDoc.materials ?? []), shaderMaterial];
const { group: smokeGroup } = applyNodeGroupOperator(materialDoc, 'createFromSelection', {
  materialId: 'shader',
  nodeIds: [noiseNode?.id as string],
  name: 'Noise Group',
});
const groupedEval = evaluateShaderTree(
  shaderMaterial,
  { uv: [0.1, 0.2] },
  [],
  materialDoc.nodeGroups ?? [],
);
const smokeAsset = exportNodeGroup(materialDoc, smokeGroup?.id as string);
check(
  'node groups create-from-selection + evaluation + users + export',
  smokeGroup?.name === 'Noise Group' &&
    shaderMaterial.nodeTree?.nodes.some((n) => n.type === 'group') === true &&
    JSON.stringify(groupedEval.principled.baseColor) ===
      JSON.stringify(shaderEvalA.principled.baseColor) &&
    nodeGroupUsers(materialDoc).get(smokeGroup?.id as string) === 1 &&
    smokeAsset.format === 'dockflow-node-group',
);

// World + light shader nodes (slice 26): background strength,
// light-path split, light falloff distance.
const smokeWorld = activeWorld(materialDoc);
applyWorldOperator(materialDoc, 'update', {
  worldId: smokeWorld?.id,
  color: [0.25, 0.5, 0.75],
  strength: 2,
  useNodes: false,
});
materialDoc.objects.push({
  id: 'smoke-light',
  name: 'Smoke Light',
  kind: 'light' as const,
  light: defaultLight('point'),
  transform: identityTransform(),
  color: '#ffffff',
  visible: true,
});
const smokeLight = materialDoc.objects.find((o) => o.kind === 'light');
if (smokeLight) {
  applyLightTreeOperator(materialDoc, smokeLight, 'setUseNodes', { useNodes: true });
  applyLightTreeOperator(materialDoc, smokeLight, 'add', { nodeType: 'lightFalloff' });
  const falloff = smokeLight.light?.nodeTree?.nodes.find((n) => n.type === 'lightFalloff');
  const emission = smokeLight.light?.nodeTree?.nodes.find((n) => n.type === 'emission');
  applyLightTreeOperator(materialDoc, smokeLight, 'link', {
    link: {
      fromNode: falloff?.id as string,
      fromSocket: 'Quadratic',
      toNode: emission?.id as string,
      toSocket: 'Strength',
    },
  });
}
check(
  'world background + light falloff evaluation',
  JSON.stringify(evaluateWorld(materialDoc).radiance) === JSON.stringify([0.5, 1, 1.5]) &&
    smokeLight !== undefined &&
    Math.abs(evaluateLight(materialDoc, smokeLight, { distance: 10 }).nodeStrength - 1) < 1e-9,
);

// Geometry Nodes (slice 27): scatter instances on the cube, realize.
const { group: smokeGeoGroup } = applyGeometryNodeOperator(materialDoc, 'create', {
  name: 'Smoke Scatter',
});
if (smokeGeoGroup) {
  applyGeometryNodeOperator(materialDoc, 'addNode', {
    groupId: smokeGeoGroup.id,
    nodeType: 'distributePointsOnFaces',
  });
  applyGeometryNodeOperator(materialDoc, 'addNode', {
    groupId: smokeGeoGroup.id,
    nodeType: 'cube',
  });
  applyGeometryNodeOperator(materialDoc, 'addNode', {
    groupId: smokeGeoGroup.id,
    nodeType: 'instanceOnPoints',
  });
  applyGeometryNodeOperator(materialDoc, 'addNode', {
    groupId: smokeGeoGroup.id,
    nodeType: 'realizeInstances',
  });
  const freshGroup = () =>
    materialDoc.geometryNodeGroups?.find((g) => g.id === smokeGeoGroup.id) as typeof smokeGeoGroup;
  const byType = (type: string) => freshGroup().nodes.find((n) => n.type === type)?.id as string;
  const linkGeo = (fromNode: string, fromSocket: string, toNode: string, toSocket: string) =>
    applyGeometryNodeOperator(materialDoc, 'link', {
      groupId: smokeGeoGroup.id,
      link: { fromNode, fromSocket, toNode, toSocket },
    });
  linkGeo('group-input', 'Geometry', byType('distributePointsOnFaces'), 'Mesh');
  linkGeo(byType('distributePointsOnFaces'), 'Points', byType('instanceOnPoints'), 'Points');
  linkGeo(byType('cube'), 'Mesh', byType('instanceOnPoints'), 'Instance');
  linkGeo(byType('instanceOnPoints'), 'Instances', byType('realizeInstances'), 'Geometry');
  linkGeo(byType('realizeInstances'), 'Geometry', 'group-output', 'Geometry');
}
const smokeGeoEval = smokeGeoGroup
  ? evaluateGeometryGroup(
      materialDoc,
      materialDoc.geometryNodeGroups?.find(
        (g) => g.id === smokeGeoGroup.id,
      ) as typeof smokeGeoGroup,
      primitiveMesh('cube'),
    )
  : null;
check(
  'geometry nodes scatter + realize evaluation',
  smokeGeoEval !== null &&
    smokeGeoEval.mesh.vertices.length > 8 &&
    smokeGeoEval.warnings.length === 0,
);

// Particles & Hair (slice 28): emitter falls under gravity, hair
// strands + children evaluate, groom + convert produce a curve object.
const { system: smokeEmitter } = applyParticleOperator(materialDoc, 'add', {
  objectId: 'mat-cube',
  type: 'emitter',
  settings: { count: 100, frameStart: 1, frameEnd: 10, lifetime: 50 },
});
const smokeEmitterEval = smokeEmitter
  ? evaluateParticleSystem(materialDoc, smokeEmitter, 30)
  : null;
check(
  'particle emitter evaluation',
  smokeEmitterEval !== null &&
    smokeEmitterEval.aliveCount === 100 &&
    smokeEmitterEval.meanVelocity[1] < 0,
);
const { system: smokeHair } = applyParticleOperator(materialDoc, 'add', {
  objectId: 'mat-cube',
  type: 'hair',
  settings: { count: 40, hairLength: 0.5, childrenType: 'simple', childrenDisplay: 2 },
});
const smokeHairEval = smokeHair ? evaluateParticleSystem(materialDoc, smokeHair, 1) : null;
check(
  'hair strands + children evaluation',
  smokeHairEval !== null && smokeHairEval.strandCount === 120 && smokeHairEval.childCount === 80,
);
const smokeConvert = smokeHair
  ? applyParticleOperator(materialDoc, 'convertToCurves', { systemId: smokeHair.id })
  : null;
check(
  'hair convert to curves',
  smokeConvert?.createdObjectId !== undefined &&
    materialDoc.objects.some(
      (object) => object.id === smokeConvert.createdObjectId && object.kind === 'curve',
    ),
);

// Physics (slice 29): active body falls, bake records frames.
applyPhysicsOperator(materialDoc, 'addActive', { objectId: 'mat-cube' });
const smokePhysics = evaluatePhysics(materialDoc, 49);
check(
  'physics rigid body falls under gravity',
  (smokePhysics.bodies[0]?.position[1] ?? 0) < (materialDoc.objects[0]?.transform.position[1] ?? 0),
);
if (materialDoc.physics) materialDoc.physics.frameEnd = 10;
applyPhysicsOperator(materialDoc, 'bake');
check('physics bake cache', materialDoc.physics?.cache?.frames.length === 10);

// Armature (slice 30): add, extrude, pose evaluation, skinning.
applyArmatureOperator(materialDoc, 'addArmature', { objectId: 'mat-cube' });
const smokeArmature = materialDoc.armatures?.[0];
applyArmatureOperator(materialDoc, 'extrudeBone', {
  armatureId: smokeArmature?.id,
  boneId: smokeArmature?.bones[0]?.id,
});
check('armature extrude adds bone', (smokeArmature?.bones.length ?? 0) === 2);
applyArmatureOperator(materialDoc, 'setPose', {
  armatureId: smokeArmature?.id,
  boneId: smokeArmature?.bones[0]?.id,
  pose: { rotation: [Math.PI / 2, 0, 0] },
});
const smokeEvaluation = smokeArmature ? evaluateArmature(smokeArmature) : null;
check(
  'armature FK pose swings child tail',
  Math.abs(smokeEvaluation?.bones[1]?.tail[1] ?? 0) > 0.5,
);
applyArmatureOperator(materialDoc, 'skin', {
  armatureId: smokeArmature?.id,
  objectId: 'mat-cube',
  mode: 'automatic',
});
check(
  'armature skinning writes vertex groups',
  (materialDoc.objects[0]?.mesh?.paint?.vertexGroups.length ?? 0) >= 1,
);

applyAnimationOperator(materialDoc, 'insertKeyframe', {
  objectId: 'mat-cube',
  frame: 1,
  keyingSetId: 'location',
});
check(
  'animation keyframe insert + evaluate',
  evaluateAnimation(materialDoc, 1).values['objects.mat-cube.transform.position[1]'] !== undefined,
);
applyAnimationOperator(materialDoc, 'pushDownAction', {});
check('animation NLA push-down', (materialDoc.animation?.nlaTracks[0]?.strips.length ?? 0) === 1);
applyAnimationOperator(materialDoc, 'addDriver', {
  dataPath: 'objects.mat-cube.transform.position',
  arrayIndex: 1,
  driver: { type: 'scripted', expression: 'frame * 2', variables: [] },
});
check(
  'animation driver evaluates',
  evaluateAnimation(materialDoc, 5).values['objects.mat-cube.transform.position[1]'] === 10,
);

applyGreasePencilOperator(materialDoc, 'addObject', { preset: 'monkey' });
check(
  'grease pencil monkey preset evaluates',
  evaluateGreasePencil(materialDoc, 1).strokeCount === 6,
);
applyGreasePencilOperator(materialDoc, 'drawStroke', {
  frame: 1,
  brush: 'pen',
  positions: [
    [-1, -1.5, 0],
    [0, -1.2, 0],
    [1, -1.5, 0],
  ],
});
applyGreasePencilOperator(materialDoc, 'addModifier', { modifierType: 'mirror', params: [0, 1] });
check(
  'grease pencil draw + mirror modifier',
  evaluateGreasePencil(materialDoc, 1).strokeCount === 14,
);
check(
  'grease pencil SVG export',
  (applyGreasePencilOperator(materialDoc, 'exportSvg', { frame: 1 }).svg ?? '').includes('<path'),
);

applyRenderOperator(materialDoc, 'updateSettings', {
  settings: { engine: 'cycles', output: { width: 640, height: 360, frameEnd: 3 } },
});
check(
  'render plan tiles/frames/output',
  renderPlan(materialDoc).frameCount === 3 &&
    renderPlan(materialDoc).outputPaths[0] === '/tmp/render_0001.png',
);
applyRenderOperator(materialDoc, 'togglePass', { pass: 'z' });
check('render pass toggle', renderPlan(materialDoc).passCount === 2);
check(
  'compositor evaluates default graph',
  Math.abs(evaluateCompositor(materialDoc, { width: 4, height: 2 }).meanColor[0] - 0.5) < 1e-6,
);
applyRenderOperator(materialDoc, 'queueJob');
check('render job queues', (materialDoc.render?.jobs.length ?? 0) === 1);

check(
  'sequencer defaults evaluate',
  evaluateSequencer(materialDoc, 6).activeStrips.length === 3 &&
    evaluateSequencer(materialDoc, 6).texts[0]?.body === 'Text',
);
applySequencerOperator(materialDoc, 'addStrip', { stripType: 'movie', frame: 100 });
check('sequencer strip added', sequencerPlan(materialDoc).stripCount === 4);
applySequencerOperator(materialDoc, 'splitStrip', { frame: 124 });
check('sequencer split', sequencerPlan(materialDoc).stripCount === 5);
check(
  'sequencer plan output ties to render',
  sequencerPlan(materialDoc).output.includes('640x360'),
);

applyTrackingOperator(materialDoc, { operator: 'addTrack', frame: 1, x: 0.4, y: 0.5 });
applyTrackingOperator(materialDoc, { operator: 'addMarker', frame: 50, x: 0.6, y: 0.5 });
check('tracking track + markers', solveReadout(normalizeTracking(materialDoc)).markerCount === 2);
applyTrackingOperator(materialDoc, { operator: 'addMask' });
applyTrackingOperator(materialDoc, { operator: 'addMaskLayer' });
for (const [x, y] of [
  [0.25, 0.25],
  [0.75, 0.25],
  [0.75, 0.75],
  [0.25, 0.75],
] as const)
  applyTrackingOperator(materialDoc, { operator: 'addMaskPoint', x, y });
check(
  'tracking mask coverage',
  Math.abs(
    maskCoverage(normalizeTracking(materialDoc), materialDoc.tracking?.masks[0]?.id ?? '', 1) -
      0.25,
  ) < 0.05,
);

applyScriptingOperator(materialDoc, { operator: 'insertTemplate', template: 'operator' });
const scriptingTextId = normalizeScripting(materialDoc).activeTextId;
check(
  'scripting template registers operator',
  runScriptText(materialDoc, scriptingTextId).error === '' &&
    scriptingReadout(materialDoc).registeredCount >= 1,
);
check(
  'scripting console evaluates bpy',
  runConsoleLine(materialDoc, 'len(bpy.data.objects)').value === String(materialDoc.objects.length),
);
check(
  'scripting sandbox blocks os import',
  runConsoleLine(materialDoc, 'import os').error.includes('allowlist'),
);
check(
  'scripting bundled addons present',
  normalizeScripting(materialDoc).addons.some((addon) => addon.id === 'node_wrangler'),
);

applyWorkspacesOperator(materialDoc, { operator: 'activateWorkspace', workspaceId: 'scripting' });
check(
  'workspaces builtins + scripting layout',
  normalizeWorkspaces(materialDoc).workspaces.length === 15 &&
    workspacesReadout(materialDoc).editorTypes.includes('text'),
);
applyWorkspacesOperator(materialDoc, { operator: 'splitArea' });
check('workspaces split + undo history', workspacesReadout(materialDoc).status.canUndo);
applyWorkspacesOperator(materialDoc, { operator: 'undoLayout' });
check(
  'workspaces search + pies',
  workspacesReadout(materialDoc, 'principled').search[0]?.id === 'shader.principled' &&
    workspacesReadout(materialDoc).pies.length === 7,
);
check(
  'workspaces theme export',
  applyWorkspacesOperator(materialDoc, {
    operator: 'exportTheme',
    format: 'xml',
  }).output[0]?.includes('<theme') === true,
);

applyInputOperator(materialDoc, { operator: 'setPreset', preset: 'industryCompatible' });
check(
  'input industry preset + resolution',
  normalizeInput(materialDoc).bindings.length > 80 &&
    inputReadout(materialDoc, { chord: 'W', context: 'global' }).resolved?.operator ===
      'transform.translate',
);
applyInputOperator(materialDoc, { operator: 'restoreDefaults' });
check(
  'input numeric expression + conflicts',
  Math.abs(evaluateNumericExpression('2cm + 1m').value - 1.02) < 1e-9 &&
    inputReadout(materialDoc).conflicts.some((conflict) => conflict.kind === 'shell'),
);
check(
  'input keymap export',
  applyInputOperator(materialDoc, { operator: 'exportKeymap' }).output[0]?.includes(
    'dockflow-blender-keymap',
  ) === true,
);

applyPerformanceOperator(materialDoc, {
  operator: 'updateSetting',
  key: 'simplify.enabled',
  value: true,
});
check(
  'performance statistics + frame budget + hash',
  performanceReadout(materialDoc).statistics.objects > 0 &&
    performanceReadout(materialDoc).frameBudget.budgetMs > 16 &&
    performanceReadout(materialDoc).hash.length === 24,
);
const perfJob = applyPerformanceOperator(materialDoc, {
  operator: 'enqueueJob',
  kind: 'render',
  priority: 5,
}).output[0];
check(
  'performance job queue + depsgraph skip',
  performanceReadout(materialDoc).jobs.next.includes(perfJob ?? '') &&
    performanceReadout(materialDoc).depsgraph.geometryReevaluations === 0,
);

const tools = buildToolRegistry(appRouter).map((tool) => tool.name);
for (const expected of [
  'dockflow_blender_list',
  'dockflow_blender_create',
  'dockflow_blender_addObject',
  'dockflow_blender_updateObject',
  'dockflow_blender_importGltf',
  'dockflow_blender_exportGltf',
  'dockflow_blender_meshOperator',
  'dockflow_blender_meshStatistics',
  'dockflow_blender_addModifier',
  'dockflow_blender_applyModifier',
  'dockflow_blender_addConstraint',
  'dockflow_blender_evaluatedObject',
  'dockflow_blender_updateCurve',
  'dockflow_blender_curveOperator',
  'dockflow_blender_curveStatistics',
  'dockflow_blender_convertToMesh',
  'dockflow_blender_updateMetaball',
  'dockflow_blender_metaballOperator',
  'dockflow_blender_metaballStatistics',
  'dockflow_blender_textFonts',
  'dockflow_blender_updateText',
  'dockflow_blender_textStatistics',
  'dockflow_blender_convertTextToCurve',
  'dockflow_blender_updateSurface',
  'dockflow_blender_surfaceOperator',
  'dockflow_blender_surfaceStatistics',
  'dockflow_blender_updateLattice',
  'dockflow_blender_latticeOperator',
  'dockflow_blender_latticeStatistics',
  'dockflow_blender_updateEmpty',
  'dockflow_blender_updateLight',
  'dockflow_blender_updateCamera',
  'dockflow_blender_updateSpeaker',
  'dockflow_blender_sceneObjectStatistics',
  'dockflow_blender_updateVolume',
  'dockflow_blender_volumeOperator',
  'dockflow_blender_volumeStatistics',
  'dockflow_blender_volumeSlice',
  'dockflow_blender_updatePointCloud',
  'dockflow_blender_pointCloudOperator',
  'dockflow_blender_pointCloudStatistics',
  'dockflow_blender_sculptStroke',
  'dockflow_blender_sculptFilter',
  'dockflow_blender_sculptMaskOperator',
  'dockflow_blender_sculptFaceSetOperator',
  'dockflow_blender_sculptRemesh',
  'dockflow_blender_sculptStatistics',
  'dockflow_blender_sculptMultires',
  'dockflow_blender_sculptMaskBy',
  'dockflow_blender_sculptHide',
  'dockflow_blender_sculptTrim',
  'dockflow_blender_paintStroke',
  'dockflow_blender_paintOperator',
  'dockflow_blender_vertexGroup',
  'dockflow_blender_paintSample',
  'dockflow_blender_paintStatistics',
  'dockflow_blender_brushAssets',
  'dockflow_blender_brushAssetSave',
  'dockflow_blender_brushAssetDelete',
  'dockflow_blender_uvUnwrap',
  'dockflow_blender_uvMap',
  'dockflow_blender_uvSeams',
  'dockflow_blender_uvOperator',
  'dockflow_blender_uvStatistics',
  'dockflow_blender_uvLayout',
  'dockflow_blender_materials',
  'dockflow_blender_materialCreate',
  'dockflow_blender_materialUpdate',
  'dockflow_blender_materialOperator',
  'dockflow_blender_materialSlot',
  'dockflow_blender_materialAssignFaces',
  'dockflow_blender_materialSelectFaces',
  'dockflow_blender_materialPreview',
  'dockflow_blender_materialStatistics',
  'dockflow_blender_shaderNodeCatalogue',
  'dockflow_blender_materialNodeTree',
  'dockflow_blender_materialNodeOperator',
  'dockflow_blender_materialNodeEvaluate',
  'dockflow_blender_materialNodePreview',
  'dockflow_blender_images',
  'dockflow_blender_imageCreate',
  'dockflow_blender_imageUpload',
  'dockflow_blender_imageUpdate',
  'dockflow_blender_imageOperator',
  'dockflow_blender_imageSample',
  'dockflow_blender_paintSlotOperator',
  'dockflow_blender_texturePaintStroke',
  'dockflow_blender_paintChannelSample',
  'dockflow_blender_bakeCatalogue',
  'dockflow_blender_bake',
  'dockflow_blender_bakeAll',
  'dockflow_blender_nodeGroups',
  'dockflow_blender_nodeGroupExport',
  'dockflow_blender_nodeGroupOperator',
  'dockflow_blender_worlds',
  'dockflow_blender_worldEvaluate',
  'dockflow_blender_worldOperator',
  'dockflow_blender_lightEvaluate',
  'dockflow_blender_lightTreeOperator',
  'dockflow_blender_geometryNodeGroups',
  'dockflow_blender_geometryNodeEvaluate',
  'dockflow_blender_geometryNodeOperator',
  'dockflow_blender_particleSystems',
  'dockflow_blender_particleEvaluate',
  'dockflow_blender_particleOperator',
  'dockflow_blender_physicsWorld',
  'dockflow_blender_physicsEvaluate',
  'dockflow_blender_physicsOperator',
  'dockflow_blender_armatures',
  'dockflow_blender_armatureEvaluate',
  'dockflow_blender_armatureOperator',
  'dockflow_blender_animation',
  'dockflow_blender_animationEvaluate',
  'dockflow_blender_animationOperator',
  'dockflow_blender_greasePencils',
  'dockflow_blender_greasePencilEvaluate',
  'dockflow_blender_greasePencilOperator',
  'dockflow_blender_renderSettings',
  'dockflow_blender_renderPlan',
  'dockflow_blender_renderOperator',
  'dockflow_blender_sequencer',
  'dockflow_blender_sequencerEvaluate',
  'dockflow_blender_sequencerOperator',
  'dockflow_blender_tracking',
  'dockflow_blender_trackingEvaluate',
  'dockflow_blender_trackingOperator',
  'dockflow_blender_scripting',
  'dockflow_blender_scriptingEvaluate',
  'dockflow_blender_scriptingOperator',
  'dockflow_blender_workspaces',
  'dockflow_blender_workspacesEvaluate',
  'dockflow_blender_workspacesOperator',
  'dockflow_blender_input',
  'dockflow_blender_inputEvaluate',
  'dockflow_blender_inputOperator',
  'dockflow_blender_performance',
  'dockflow_blender_performanceEvaluate',
  'dockflow_blender_performanceOperator',
]) {
  check(`MCP tool ${expected}`, tools.includes(expected));
}

if (failures > 0) {
  console.log(`blender smoke failures: ${failedLabels.join(' | ')}`);
  process.exit(1);
}
console.log('blender smoke: all ok');
