import { useEffect, useRef } from 'react';
import * as Three from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { WebGPURenderer } from 'three/webgpu';
import { evaluateTransform } from '@/lib/blender/evaluate-constraints';
import { evaluateCurveMesh, sampleSpline } from '@/lib/blender/evaluate-curve';
import {
  evaluateMetaballFamilyMesh,
  metaballBounds,
  metaballFamily,
} from '@/lib/blender/evaluate-metaball';
import { evaluateModifiers } from '@/lib/blender/evaluate-modifiers';
import { normalizePointCloud } from '@/lib/blender/evaluate-point-cloud';
import { evaluateSurfaceMesh } from '@/lib/blender/evaluate-surface';
import { evaluateVolumeMesh } from '@/lib/blender/evaluate-volume';
import { greasePencilMesh } from '@/lib/blender/grease-pencil';
import { compositePaintChannel } from '@/lib/blender/images';
import { linearToHex, materialViewportParams, normalizeMaterials } from '@/lib/blender/materials';
import { faceNormal, meshEdges } from '@/lib/blender/mesh-operators';
import { weightToColor } from '@/lib/blender/paint';
import { evaluateParticleSystem } from '@/lib/blender/particles';
import { primitiveMesh } from '@/lib/blender/primitive-mesh';
import type {
  BlenderMesh,
  BlenderObject,
  BlenderSceneDocument,
  Vec3,
} from '@/lib/blender/scene-types';
import type { SculptDab } from '@/lib/blender/sculpt';
import { effectiveMaterial } from '@/lib/blender/shader-evaluate';
import {
  blenderDabPressure,
  blenderDragThresholdScale,
  blenderFontSize,
  blenderLineWidth,
  blenderOrbitStyle,
  blenderPixelRatio,
  blenderShowGizmos,
  blenderStudioLightIntensity,
  blenderToneExposure,
  blenderZoomToMouse,
  normalizeWorkspaces,
} from '@/lib/blender/workspaces';
import { activeWorld, evaluateWorld } from '@/lib/blender/worlds';
import { themeColorHex } from '@/lib/theme';
import { sceneObjectHelper } from './scene-object-helpers';

export type GizmoMode = 'translate' | 'rotate' | 'scale';
export type EditSelectMode = 'vertex' | 'edge' | 'face';

export interface EditSelection {
  vertices: number[];
  edges: string[];
  faces: number[];
}

interface Props {
  document: BlenderSceneDocument;
  selectedId: string | null;
  gizmoMode: GizmoMode;
  editMode: boolean;
  editSelectMode: EditSelectMode;
  editSelection: EditSelection;
  onSelect: (id: string | null) => void;
  onEditSelect: (selection: EditSelection) => void;
  /** Knife tool (K): clicks place cut points instead of selecting. */
  knifeActive?: boolean;
  knifePoints?: Vec3[];
  onKnifePoint?: (point: Vec3, viewDirection: Vec3) => void;
  /** Sculpt mode (slice 14): drag captures a stroke on the selected
   * mesh instead of orbiting/selecting; ring shows brush radius. */
  sculptActive?: boolean;
  sculptRadius?: number;
  /** Weight paint (slice 17): render the selected mesh with the
   * Blender weight colour ramp for this vertex group. */
  paintWeightGroup?: string | null;
  /** Frame at which particle systems evaluate in the viewport. */
  particleFrame?: number;
  onSculptStroke?: (points: SculptDab[]) => void;
  /** Alt-drag in sculpt mode (slice 18): lasso polygon in object
   * space + view normal, for lasso mask/hide. */
  onSculptLasso?: (polygon: Vec3[], normal: Vec3) => void;
  onTransform: (id: string, transform: BlenderObject['transform']) => void;
  onRendererKind: (kind: 'webgpu' | 'webgl') => void;
}

/** Editable mesh for display: the object's own mesh, or its primitive
 * materialised locally until the first operator persists it. */
export function displayMesh(object: BlenderObject): BlenderMesh | null {
  if (object.mesh) return object.mesh;
  if (object.kind === 'primitive' && object.primitive) return primitiveMesh(object.primitive);
  return null;
}

/** Object-mode display: modifier stack evaluated (client echo of the
 * server evaluation); edit mode keeps the base cage. */
export function evaluatedMesh(
  object: BlenderObject,
  document?: BlenderSceneDocument,
): BlenderMesh | null {
  const base =
    displayMesh(object) ??
    (object.kind === 'curve' && object.curve
      ? evaluateCurveMesh(object.curve)
      : object.kind === 'surface' && object.surface
        ? evaluateSurfaceMesh(object.surface)
        : object.kind === 'metaball' && document && object.metaball?.display !== 'bounds'
          ? evaluateMetaballFamilyMesh(document, object)
          : object.kind === 'volume' &&
              object.volume &&
              (object.volume.display === 'mesh' || object.volume.display === 'wire')
            ? evaluateVolumeMesh(object.volume)
            : object.kind === 'greasePencil' && object.greasePencil
              ? greasePencilMesh(object.greasePencil, 1, true)
              : null);
  if (!base) return null;
  if ((object.modifiers?.length ?? 0) === 0) return base;
  const evaluated = evaluateModifiers(base, object.modifiers, {
    object,
    objects: document?.objects ?? [],
    ...(document ? { document } : {}),
  });
  // Face material assignment survives modifiers that keep face count.
  if (base.faceMaterialIndices && evaluated.faces.length === base.faces.length) {
    evaluated.faceMaterialIndices = [...base.faceMaterialIndices];
  }
  if (base.uv && evaluated.faces.length === base.faces.length) {
    evaluated.uv = base.uv;
  }
  return evaluated;
}

const FACE_SET_TINTS: Vec3[] = [
  [1, 1, 1],
  [1, 0.55, 0.55],
  [0.55, 1, 0.55],
  [0.55, 0.55, 1],
  [1, 1, 0.55],
  [1, 0.55, 1],
  [0.55, 1, 1],
  [1, 0.8, 0.55],
];

function sculptVertexColor(
  mesh: BlenderMesh,
  vertex: number,
  faceIndex: number,
  weightGroup?: string | null,
): Vec3 {
  if (weightGroup) {
    const group = mesh.paint?.vertexGroups.find((g) => g.name === weightGroup);
    return weightToColor(group?.weights[vertex] ?? 0);
  }
  const data = mesh.sculpt;
  if (!data) return [1, 1, 1];
  const paint = data.colors[vertex] ?? [1, 1, 1];
  const mask = data.mask[vertex] ?? 0;
  const tint = FACE_SET_TINTS[(data.faceSets[faceIndex] ?? 0) % FACE_SET_TINTS.length] as Vec3;
  const shade = 1 - mask * 0.75;
  return [paint[0] * tint[0] * shade, paint[1] * tint[1] * shade, paint[2] * tint[2] * shade];
}

function meshGeometry(
  mesh: BlenderMesh,
  smooth: boolean,
  weightGroup?: string | null,
): Three.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const uvMap = mesh.uv?.maps[mesh.uv.renderIndex] ?? mesh.uv?.maps[mesh.uv.activeIndex];
  const triFace: number[] = [];
  if (smooth) {
    const accumulated = mesh.vertices.map(() => new Three.Vector3());
    mesh.faces.forEach((face) => {
      const n = faceNormal(mesh, face);
      for (const v of face) accumulated[v]?.add(new Three.Vector3(...n));
    });
    mesh.vertices.forEach((v, i) => {
      positions.push(...v);
      const n = (accumulated[i] as Three.Vector3).normalize();
      normals.push(n.x, n.y, n.z);
      colors.push(...sculptVertexColor(mesh, i, 0, weightGroup));
      uvs.push(0, 0);
    });
    // Smooth shading shares vertices: first face corner wins.
    mesh.faces.forEach((face, faceIndex) => {
      face.forEach((v, corner) => {
        const uv = uvMap?.uvs[faceIndex]?.[corner];
        if (uv) {
          uvs[v * 2] = uv[0];
          uvs[v * 2 + 1] = uv[1];
        }
      });
    });
    mesh.faces.forEach((face, faceIndex) => {
      if (mesh.sculpt?.hiddenFaces?.[faceIndex]) return;
      for (let i = 1; i < face.length - 1; i++) {
        indices.push(face[0] as number, face[i] as number, face[i + 1] as number);
        triFace.push(faceIndex);
      }
    });
  } else {
    mesh.faces.forEach((face, faceIndex) => {
      if (mesh.sculpt?.hiddenFaces?.[faceIndex]) return;
      const n = faceNormal(mesh, face);
      const base = positions.length / 3;
      face.forEach((v, corner) => {
        positions.push(...(mesh.vertices[v] as [number, number, number]));
        normals.push(...n);
        colors.push(...sculptVertexColor(mesh, v, faceIndex, weightGroup));
        const uv = uvMap?.uvs[faceIndex]?.[corner] ?? [0, 0];
        uvs.push(uv[0], uv[1]);
      });
      for (let i = 1; i < face.length - 1; i++) {
        indices.push(base, base + i, base + i + 1);
        triFace.push(faceIndex);
      }
    });
  }
  const geometry = new Three.BufferGeometry();
  geometry.setAttribute('position', new Three.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Three.Float32BufferAttribute(normals, 3));
  if (mesh.sculpt || weightGroup) {
    geometry.setAttribute('color', new Three.Float32BufferAttribute(colors, 3));
  }
  if (uvMap) {
    geometry.setAttribute('uv', new Three.Float32BufferAttribute(uvs, 2));
  }
  // Material groups (slice 21): reorder triangles by slot so each
  // slot is one contiguous draw group; triFace follows the reorder
  // so picking still maps to the original face.
  const slotOfFace = mesh.faceMaterialIndices;
  if (slotOfFace?.length) {
    const order = triFace
      .map((face, tri) => ({ face, tri, slot: slotOfFace[face] ?? 0 }))
      .sort((a, b) => a.slot - b.slot || a.tri - b.tri);
    const sortedIndices: number[] = [];
    const sortedFaces: number[] = [];
    let groupStart = 0;
    let groupSlot = order[0]?.slot ?? 0;
    order.forEach((entry, position) => {
      if (entry.slot !== groupSlot) {
        geometry.addGroup(groupStart * 3, (position - groupStart) * 3, groupSlot);
        groupStart = position;
        groupSlot = entry.slot;
      }
      sortedIndices.push(
        indices[entry.tri * 3] as number,
        indices[entry.tri * 3 + 1] as number,
        indices[entry.tri * 3 + 2] as number,
      );
      sortedFaces.push(entry.face);
    });
    if (order.length) {
      geometry.addGroup(groupStart * 3, (order.length - groupStart) * 3, groupSlot);
    }
    geometry.setIndex(sortedIndices);
    geometry.userData.triFace = sortedFaces;
    return geometry;
  }
  geometry.setIndex(indices);
  geometry.userData.triFace = triFace;
  return geometry;
}

/** Viewport chrome colours from the theme stack (customisation audit:
 * no hardcoded canvas palette — profiles/themes recolour the viewport
 * like Monaco/xterm; fallbacks only for unparseable vars). */
function viewportPalette() {
  const v = (name: string, fallback: string) => themeColorHex(name, fallback);
  return {
    background: v('--background', '#1a1a1a'),
    gridMajor: v('--muted-foreground', '#444444'),
    gridMinor: v('--border', '#2c2c2c'),
    foreground: v('--foreground', '#e5e5e5'),
    selection: v('--highlight-color', '#ff8c1a'),
    lightHelper: v('--warning', '#ffdd88'),
    cameraHelper: v('--info', '#88aaff'),
  };
}

/** Particle/hair viewport echo (slice 28): same engine as the server,
 * points for emitters (velocity streaks for line/path), line segments
 * for hair strands. Hidden / render-none systems draw nothing. */
function particleViewportObjects(
  doc: BlenderSceneDocument,
  object: BlenderObject,
  frame: number,
  color: string,
): Three.Object3D[] {
  const objects: Three.Object3D[] = [];
  for (const system of doc.particleSystems ?? []) {
    if (system.objectId !== object.id || !system.showViewport) continue;
    if (system.settings.renderType === 'none') continue;
    const evaluation = evaluateParticleSystem(doc, system, frame);
    if (evaluation.particles.length) {
      const geometry = new Three.BufferGeometry();
      geometry.setAttribute(
        'position',
        new Three.Float32BufferAttribute(
          evaluation.particles.flatMap((particle) => particle.position),
          3,
        ),
      );
      const points = new Three.Points(
        geometry,
        new Three.PointsMaterial({
          color,
          size: Math.max(0.01, system.settings.size * 2),
          sizeAttenuation: true,
        }),
      );
      points.userData.blenderId = object.id;
      objects.push(points);
      if (system.settings.renderType === 'line' || system.settings.renderType === 'path') {
        const streaks: number[] = [];
        for (const particle of evaluation.particles) {
          streaks.push(
            ...particle.position,
            particle.position[0] - particle.velocity[0] * 0.05,
            particle.position[1] - particle.velocity[1] * 0.05,
            particle.position[2] - particle.velocity[2] * 0.05,
          );
        }
        const streakGeometry = new Three.BufferGeometry();
        streakGeometry.setAttribute('position', new Three.Float32BufferAttribute(streaks, 3));
        const lines = new Three.LineSegments(
          streakGeometry,
          new Three.LineBasicMaterial({ color, transparent: true, opacity: 0.6 }),
        );
        lines.userData.blenderId = object.id;
        objects.push(lines);
      }
    }
    if (evaluation.strands.length) {
      const segments: number[] = [];
      for (const strand of evaluation.strands) {
        for (let i = 0; i + 1 < strand.points.length; i++) {
          segments.push(...(strand.points[i] as Vec3), ...(strand.points[i + 1] as Vec3));
        }
      }
      const geometry = new Three.BufferGeometry();
      geometry.setAttribute('position', new Three.Float32BufferAttribute(segments, 3));
      const lines = new Three.LineSegments(
        geometry,
        new Three.LineBasicMaterial({ color, transparent: true, opacity: 0.85 }),
      );
      lines.userData.blenderId = object.id;
      objects.push(lines);
    }
  }
  return objects;
}

/** Imperative three.js viewport: WebGPURenderer first (final
 * architecture), WebGLRenderer only as capability fallback with the
 * identical scene. React owns chrome; this owns canvas/buffers/gizmos. */
export function BlenderViewport(props: Props) {
  const {
    document,
    selectedId,
    gizmoMode,
    editMode,
    editSelectMode,
    editSelection,
    knifeActive,
    knifePoints,
    sculptActive,
    sculptRadius,
    paintWeightGroup,
    particleFrame,
  } = props;
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef(props);
  stateRef.current = props;
  const syncRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    void [
      document,
      selectedId,
      gizmoMode,
      editMode,
      editSelectMode,
      editSelection,
      knifeActive,
      knifePoints,
      sculptActive,
      sculptRadius,
      paintWeightGroup,
      particleFrame,
    ]; // trigger only: sync reads latest via stateRef
    syncRef.current?.();
  }, [
    document,
    selectedId,
    gizmoMode,
    editMode,
    editSelectMode,
    editSelection,
    knifeActive,
    knifePoints,
    sculptActive,
    sculptRadius,
    paintWeightGroup,
    particleFrame,
  ]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    const scene = new Three.Scene();
    const palette = viewportPalette();
    scene.background = new Three.Color(palette.background);
    const camera = new Three.PerspectiveCamera(50, 1, 0.1, 1000);
    camera.position.set(7, 5, 7);
    let grid = new Three.GridHelper(20, 20, palette.gridMajor, palette.gridMinor);
    scene.add(grid);
    scene.add(new Three.AxesHelper(2));
    const hemisphere = new Three.HemisphereLight(palette.foreground, palette.background, 1.2);
    scene.add(hemisphere);

    let renderer: WebGPURenderer | Three.WebGLRenderer | null = null;
    let orbit: OrbitControls | null = null;
    let gizmo: TransformControls | null = null;
    let frame = 0;
    const nodes = new Map<string, Three.Object3D>();
    const assetScenes = new Map<string, Three.Object3D>();
    const loader = new GLTFLoader();

    const overlay = new Three.Group();
    scene.add(overlay);
    const sync = () => {
      const {
        document: doc,
        selectedId: selected,
        gizmoMode: mode,
        editMode: editing,
        editSelection: editSel,
      } = stateRef.current;
      const palette = viewportPalette();
      // Active world (slice 26) drives background + hemisphere;
      // worldless scenes keep the theme palette.
      if (activeWorld(doc)) {
        const up = evaluateWorld(doc, { direction: [0, 1, 0], rayType: 'camera' });
        const down = evaluateWorld(doc, { direction: [0, -1, 0], rayType: 'diffuse' });
        scene.background = new Three.Color(linearToHex(up.radiance));
        hemisphere.color.set(linearToHex(up.radiance));
        hemisphere.groundColor.set(linearToHex(down.radiance));
        hemisphere.intensity = 0.4 + Math.min(2, up.strength);
      } else {
        scene.background = new Three.Color(palette.background);
        hemisphere.color.set(palette.foreground);
        hemisphere.groundColor.set(palette.background);
        hemisphere.intensity = blenderStudioLightIntensity(normalizeWorkspaces(doc).preferences);
      }
      scene.remove(grid);
      grid = new Three.GridHelper(20, 20, palette.gridMajor, palette.gridMinor);
      scene.add(grid);
      const seen = new Set<string>();
      const renderedAssets = new Set<string>();
      for (const object of doc.objects) {
        seen.add(object.id);
        let node = nodes.get(object.id);
        if (!node) {
          node = new Three.Group();
          node.userData.blenderId = object.id;
          nodes.set(object.id, node);
          scene.add(node);
        }
        node.name = object.name;
        node.visible = object.visible;
        const evaluated = evaluateTransform(object, doc.objects);
        node.position.set(...evaluated.position);
        node.rotation.set(...evaluated.rotation);
        node.scale.set(...evaluated.scale);
        // Rebuild children when kind/asset/colour changes.
        const meshData =
          (editing || stateRef.current.sculptActive) && object.id === selected
            ? (displayMesh(object) ?? evaluatedMesh(object, doc))
            : evaluatedMesh(object, doc);
        const familySignature =
          object.kind === 'metaball'
            ? JSON.stringify(
                doc.objects
                  .filter((candidate) => candidate.kind === 'metaball')
                  .map((candidate) => [candidate.name, candidate.transform, candidate.metaball]),
              )
            : '';
        const latticeSignature =
          object.kind === 'lattice' ||
          (object.modifiers ?? []).some((modifier) => modifier.type === 'lattice')
            ? JSON.stringify(
                doc.objects
                  .filter((candidate) => candidate.kind === 'lattice')
                  .map((candidate) => [candidate.id, candidate.transform, candidate.lattice]),
              )
            : '';
        const volumeSignature =
          object.kind === 'volume' && object.volume
            ? `${object.volume.resolution.join('x')}:${object.volume.size.join(',')}:${object.volume.threshold}:${object.volume.clipMin}:${object.volume.clipMax}:${object.volume.display}:${object.volume.sliceAxis}:${object.volume.slicePosition}:${object.volume.grids.map((grid) => `${grid.name}:${grid.values.length}:${grid.values.reduce((sum, value) => sum + value, 0).toFixed(3)}`).join('|')}`
            : object.kind === 'pointCloud' && object.pointCloud
              ? `${object.pointCloud.points.length}:${object.pointCloud.displaySize}:${object.pointCloud.points.reduce((sum, point) => sum + point.co[0] + point.co[1] + point.co[2] + point.radius, 0).toFixed(3)}:${object.pointCloud.points[0]?.color ?? ''}`
              : '';
        const particleSignature = JSON.stringify(
          (doc.particleSystems ?? []).filter((system) => system.objectId === object.id),
        );
        const signature = `${stateRef.current.particleFrame ?? 30}:${particleSignature}:${editing}:${familySignature}:${latticeSignature}:${volumeSignature}:${JSON.stringify(object.curve ?? null)}:${JSON.stringify(object.surface ?? null)}:${JSON.stringify(object.greasePencil ?? null)}:${JSON.stringify(object.empty ?? object.light ?? object.camera ?? object.speaker ?? null)}:${JSON.stringify(object.modifiers ?? [])}:${object.kind}:${object.primitive ?? ''}:${object.assetId ?? ''}:${object.color}:${JSON.stringify(object.materialSlots ?? [])}:${JSON.stringify(doc.materials ?? [])}:${JSON.stringify(doc.images ?? [])}:${object.id === selected}:${object.id === selected ? (stateRef.current.paintWeightGroup ?? '') : ''}:${palette.selection}:${palette.lightHelper}:${palette.cameraHelper}`;
        if (node.userData.signature !== signature || node.userData.meshData !== object.mesh) {
          node.userData.signature = signature;
          node.userData.meshData = object.mesh;
          node.clear();
          if (meshData) {
            const smooth =
              meshData.shadeSmooth ??
              (object.primitive !== undefined &&
                object.primitive !== 'cube' &&
                object.primitive !== 'plane');
            const weightGroup = object.id === selected ? stateRef.current.paintWeightGroup : null;
            // Material slots (slice 21): one physical material per
            // slot; empty slots / no slots fall back to object colour.
            const materialsById = new Map(
              normalizeMaterials(doc).map((material) => [material.id, material]),
            );
            const slotMaterials = (object.materialSlots ?? []).map((slot) => {
              const material = slot.materialId ? materialsById.get(slot.materialId) : undefined;
              if (!material || weightGroup) return null;
              const effective = effectiveMaterial(
                material,
                {},
                doc.images ?? [],
                doc.nodeGroups ?? [],
              );
              const params = materialViewportParams(effective);
              const composite = compositePaintChannel(
                doc,
                material,
                'baseColor',
                effective.principled.baseColor,
              );
              let map: Three.DataTexture | undefined;
              if (composite) {
                map = new Three.DataTexture(composite.pixels, composite.width, composite.height);
                map.colorSpace = Three.SRGBColorSpace;
                map.wrapS = Three.RepeatWrapping;
                map.wrapT = Three.RepeatWrapping;
                map.flipY = true;
                map.needsUpdate = true;
              }
              return new Three.MeshPhysicalMaterial({
                color: map ? '#ffffff' : params.color,
                ...(map ? { map } : {}),
                metalness: params.metalness,
                roughness: params.roughness,
                ior: params.ior,
                transmission: params.transmission,
                thickness: params.thickness,
                attenuationColor: new Three.Color(params.attenuationColor),
                specularIntensity: params.specularIntensity,
                specularColor: new Three.Color(params.specularColor),
                clearcoat: params.clearcoat,
                clearcoatRoughness: params.clearcoatRoughness,
                sheen: params.sheen,
                sheenRoughness: params.sheenRoughness,
                sheenColor: new Three.Color(params.sheenColor),
                emissive: new Three.Color(params.emissive),
                emissiveIntensity: params.emissiveIntensity,
                iridescence: params.iridescence,
                iridescenceIOR: params.iridescenceIOR,
                iridescenceThicknessRange: params.iridescenceThicknessRange,
                anisotropy: params.anisotropy,
                anisotropyRotation: params.anisotropyRotation,
                transparent: params.transparent,
                opacity: params.alpha,
                alphaTest: params.alphaTest,
                side: params.side === 'front' ? Three.FrontSide : Three.DoubleSide,
                vertexColors: !!meshData.sculpt,
              });
            });
            const fallbackMaterial = new Three.MeshStandardMaterial({
              color: weightGroup ? '#ffffff' : object.color,
              vertexColors: !!meshData.sculpt || !!weightGroup,
              roughness: 0.8,
              emissive:
                object.id === selected && !editing
                  ? new Three.Color(palette.selection).multiplyScalar(0.25)
                  : new Three.Color(0x000000),
              side: Three.DoubleSide,
              wireframe:
                (object.kind === 'metaball' && object.metaball?.display === 'wire') ||
                (object.kind === 'volume' && object.volume?.display === 'wire'),
              transparent: object.kind === 'volume',
              opacity: object.kind === 'volume' ? 0.55 : 1,
            });
            const mesh = new Three.Mesh(
              meshGeometry(meshData, smooth, weightGroup),
              slotMaterials.length && slotMaterials.some(Boolean)
                ? slotMaterials.map((material) => material ?? fallbackMaterial)
                : fallbackMaterial,
            );
            mesh.userData.blenderId = object.id;
            node.add(mesh);
            if (object.kind === 'surface' && object.surface && object.id === selected) {
              // Control cage: net lines + control points for the
              // selected surface (edit-mode dragging remains).
              const { points, pointsU, pointsV, cyclicU, cyclicV } = object.surface;
              const cagePositions: number[] = [];
              const at = (u: number, v: number) =>
                points[(v % pointsV) * pointsU + (u % pointsU)]?.co ?? [0, 0, 0];
              for (let v = 0; v < pointsV; v++) {
                for (let u = 0; u < pointsU; u++) {
                  if (u + 1 < pointsU || cyclicU) cagePositions.push(...at(u, v), ...at(u + 1, v));
                  if (v + 1 < pointsV || cyclicV) cagePositions.push(...at(u, v), ...at(u, v + 1));
                }
              }
              const cageGeometry = new Three.BufferGeometry();
              cageGeometry.setAttribute(
                'position',
                new Three.Float32BufferAttribute(cagePositions, 3),
              );
              node.add(
                new Three.LineSegments(
                  cageGeometry,
                  new Three.LineBasicMaterial({ color: palette.selection }),
                ),
              );
              const pointGeometry = new Three.BufferGeometry();
              pointGeometry.setAttribute(
                'position',
                new Three.Float32BufferAttribute(
                  points.flatMap((cp) => cp.co),
                  3,
                ),
              );
              node.add(
                new Three.Points(
                  pointGeometry,
                  new Three.PointsMaterial({ color: palette.foreground, size: 0.06 }),
                ),
              );
            }
          } else if (
            object.kind === 'mesh' &&
            object.assetId &&
            !renderedAssets.has(object.assetId)
          ) {
            renderedAssets.add(object.assetId);
            const cached = assetScenes.get(object.assetId);
            if (cached) {
              node.add(cached.clone(true));
            } else {
              const asset = doc.assets[object.assetId];
              if (asset) {
                const bytes = Uint8Array.from(atob(asset.dataBase64), (c) => c.charCodeAt(0));
                loader.parse(bytes.buffer as ArrayBuffer, '', (gltf) => {
                  assetScenes.set(object.assetId as string, gltf.scene);
                  node?.add(gltf.scene.clone(true));
                });
              }
            }
          } else if (object.kind === 'curve' && object.curve) {
            // Unbevelled curve: sampled spline lines + control points.
            for (const spline of object.curve.splines) {
              const samples = sampleSpline(spline, object.curve.resolutionU);
              const positions: number[] = [];
              samples.forEach((sample, i) => {
                const next = samples[i + 1] ?? (spline.cyclic ? samples[0] : undefined);
                if (next) positions.push(...sample.co, ...next.co);
              });
              const lineGeometry = new Three.BufferGeometry();
              lineGeometry.setAttribute('position', new Three.Float32BufferAttribute(positions, 3));
              const line = new Three.LineSegments(
                lineGeometry,
                new Three.LineBasicMaterial({
                  color: object.id === selected ? palette.selection : object.color,
                }),
              );
              line.userData.blenderId = object.id;
              node.add(line);
              const pointGeometry = new Three.BufferGeometry();
              pointGeometry.setAttribute(
                'position',
                new Three.Float32BufferAttribute(
                  spline.points.flatMap((cp) => cp.co),
                  3,
                ),
              );
              node.add(
                new Three.Points(
                  pointGeometry,
                  new Three.PointsMaterial({ color: palette.foreground, size: 0.06 }),
                ),
              );
            }
          } else if (object.kind === 'metaball' && object.metaball) {
            // Basis in bounds display, or a non-basis family member:
            // element influence wire spheres (+ family bounds box).
            const family = metaballFamily(doc, object);
            if (family?.basis.id === object.id && object.metaball.display === 'bounds') {
              const bounds = metaballBounds(family.elements);
              const size: Vec3 = [
                bounds.max[0] - bounds.min[0],
                bounds.max[1] - bounds.min[1],
                bounds.max[2] - bounds.min[2],
              ];
              const box = new Three.LineSegments(
                new Three.EdgesGeometry(new Three.BoxGeometry(...size)),
                new Three.LineBasicMaterial({
                  color: object.id === selected ? palette.selection : object.color,
                }),
              );
              box.position.set(
                (bounds.min[0] + bounds.max[0]) / 2,
                (bounds.min[1] + bounds.max[1]) / 2,
                (bounds.min[2] + bounds.max[2]) / 2,
              );
              box.userData.blenderId = object.id;
              node.add(box);
            }
            for (const element of object.metaball.elements) {
              const helper = new Three.LineSegments(
                new Three.EdgesGeometry(new Three.SphereGeometry(element.radius, 12, 8)),
                new Three.LineBasicMaterial({
                  color: element.negative
                    ? palette.cameraHelper
                    : object.id === selected
                      ? palette.selection
                      : object.color,
                }),
              );
              helper.position.set(...element.co);
              helper.userData.blenderId = object.id;
              node.add(helper);
            }
          } else if (object.kind === 'lattice' && object.lattice) {
            // Lattice cage: grid lines + control points, always
            // visible so the deformation volume reads in object mode.
            const { points, resolutionU, resolutionV, resolutionW } = object.lattice;
            const at = (u: number, v: number, w: number) =>
              points[(w * resolutionV + v) * resolutionU + u] ?? [0, 0, 0];
            const cagePositions: number[] = [];
            for (let w = 0; w < resolutionW; w++) {
              for (let v = 0; v < resolutionV; v++) {
                for (let u = 0; u < resolutionU; u++) {
                  if (u + 1 < resolutionU) cagePositions.push(...at(u, v, w), ...at(u + 1, v, w));
                  if (v + 1 < resolutionV) cagePositions.push(...at(u, v, w), ...at(u, v + 1, w));
                  if (w + 1 < resolutionW) cagePositions.push(...at(u, v, w), ...at(u, v, w + 1));
                }
              }
            }
            const cageGeometry = new Three.BufferGeometry();
            cageGeometry.setAttribute(
              'position',
              new Three.Float32BufferAttribute(cagePositions, 3),
            );
            const cage = new Three.LineSegments(
              cageGeometry,
              new Three.LineBasicMaterial({
                color: object.id === selected ? palette.selection : object.color,
              }),
            );
            cage.userData.blenderId = object.id;
            node.add(cage);
            const pointGeometry = new Three.BufferGeometry();
            pointGeometry.setAttribute(
              'position',
              new Three.Float32BufferAttribute(
                points.flatMap((point) => point),
                3,
              ),
            );
            node.add(
              new Three.Points(
                pointGeometry,
                new Three.PointsMaterial({ color: palette.foreground, size: 0.06 }),
              ),
            );
          } else if (object.kind === 'pointCloud' && object.pointCloud) {
            // Points with per-point colour; size from mean radius.
            const cloud = normalizePointCloud(object.pointCloud);
            const geometry = new Three.BufferGeometry();
            geometry.setAttribute(
              'position',
              new Three.Float32BufferAttribute(
                cloud.points.flatMap((point) => point.co),
                3,
              ),
            );
            geometry.setAttribute(
              'color',
              new Three.Float32BufferAttribute(
                cloud.points.flatMap((point) => {
                  const colour = new Three.Color(point.color);
                  return [colour.r, colour.g, colour.b];
                }),
                3,
              ),
            );
            const meanRadius =
              cloud.points.reduce((sum, point) => sum + point.radius, 0) /
              Math.max(1, cloud.points.length);
            const points = new Three.Points(
              geometry,
              new Three.PointsMaterial({
                vertexColors: true,
                size: Math.max(0.01, meanRadius * 2 * cloud.displaySize),
                sizeAttenuation: true,
              }),
            );
            points.userData.blenderId = object.id;
            node.add(points);
          } else if (object.kind === 'volume' && object.volume) {
            // Bounds/slice display (or empty threshold mesh): domain
            // box, plus the slice plane when in slice display.
            const volume = object.volume;
            const box = new Three.LineSegments(
              new Three.EdgesGeometry(new Three.BoxGeometry(...volume.size)),
              new Three.LineBasicMaterial({
                color: object.id === selected ? palette.selection : object.color,
              }),
            );
            box.userData.blenderId = object.id;
            node.add(box);
            if (volume.display === 'slice') {
              const axis = volume.sliceAxis;
              const planeSize: Vec3 = [...volume.size] as Vec3;
              planeSize[axis] = 0.001;
              const plane = new Three.Mesh(
                new Three.BoxGeometry(...planeSize),
                new Three.MeshBasicMaterial({
                  color: palette.selection,
                  transparent: true,
                  opacity: 0.25,
                  side: Three.DoubleSide,
                }),
              );
              const offset: Vec3 = [0, 0, 0];
              offset[axis] = (volume.slicePosition - 0.5) * (volume.size[axis] as number);
              plane.position.set(...offset);
              plane.userData.blenderId = object.id;
              node.add(plane);
            }
          } else if (
            object.kind === 'light' ||
            object.kind === 'camera' ||
            object.kind === 'empty' ||
            object.kind === 'speaker'
          ) {
            node.add(sceneObjectHelper(object, doc, object.id === selected, palette));
          } else {
            node.add(new Three.AxesHelper(0.4));
          }
          for (const particleObject of particleViewportObjects(
            doc,
            object,
            stateRef.current.particleFrame ?? 30,
            object.id === selected ? palette.selection : palette.foreground,
          )) {
            node.add(particleObject);
          }
        } else if (object.kind === 'mesh' && object.assetId) {
          renderedAssets.add(object.assetId);
        }
      }
      for (const [id, node] of nodes) {
        if (!seen.has(id)) {
          scene.remove(node);
          nodes.delete(id);
        }
      }
      // Edit-mode overlay: wireframe, vertices, selection highlight.
      overlay.clear();
      const editObject = editing ? doc.objects.find((o) => o.id === selected) : undefined;
      const editMesh = editObject ? displayMesh(editObject) : null;
      if (editObject && editMesh) {
        overlay.position.set(...editObject.transform.position);
        overlay.rotation.set(...editObject.transform.rotation);
        overlay.scale.set(...editObject.transform.scale);
        const edgePositions: number[] = [];
        const selectedEdgePositions: number[] = [];
        for (const [a, b] of meshEdges(editMesh)) {
          const target = editSel.edges.includes(`${a}-${b}`)
            ? selectedEdgePositions
            : edgePositions;
          target.push(...(editMesh.vertices[a] as number[]), ...(editMesh.vertices[b] as number[]));
        }
        const lineGeometry = (data: number[]) => {
          const geometry = new Three.BufferGeometry();
          geometry.setAttribute('position', new Three.Float32BufferAttribute(data, 3));
          return geometry;
        };
        overlay.add(
          new Three.LineSegments(
            lineGeometry(edgePositions),
            new Three.LineBasicMaterial({
              color: palette.background,
              transparent: true,
              opacity: 0.55,
            }),
          ),
        );
        if (selectedEdgePositions.length > 0) {
          overlay.add(
            new Three.LineSegments(
              lineGeometry(selectedEdgePositions),
              new Three.LineBasicMaterial({ color: palette.selection }),
            ),
          );
        }
        const pointGeometry = (indices: number[]) => {
          const data: number[] = [];
          for (const i of indices) data.push(...(editMesh.vertices[i] as number[]));
          return lineGeometry(data);
        };
        overlay.add(
          new Three.Points(
            pointGeometry(editMesh.vertices.map((_, i) => i)),
            new Three.PointsMaterial({
              color: palette.foreground,
              size: 5 * blenderLineWidth(normalizeWorkspaces(doc).preferences),
              sizeAttenuation: false,
            }),
          ),
        );
        if (editSel.vertices.length > 0) {
          overlay.add(
            new Three.Points(
              pointGeometry(editSel.vertices),
              new Three.PointsMaterial({
                color: palette.selection,
                size: 8 * blenderLineWidth(normalizeWorkspaces(doc).preferences),
                sizeAttenuation: false,
              }),
            ),
          );
        }
        if (editSel.faces.length > 0) {
          const highlight: BlenderMesh = {
            vertices: editMesh.vertices,
            faces: editSel.faces.map((i) => editMesh.faces[i]).filter((f): f is number[] => !!f),
          };
          const highlightMesh = new Three.Mesh(
            meshGeometry(highlight, false),
            new Three.MeshBasicMaterial({
              color: palette.selection,
              transparent: true,
              opacity: 0.45,
              side: Three.DoubleSide,
              depthTest: false,
            }),
          );
          highlightMesh.renderOrder = 2;
          overlay.add(highlightMesh);
        }
        const knife = stateRef.current.knifePoints ?? [];
        if (knife.length > 0) {
          const data: number[] = [];
          for (const point of knife) data.push(...point);
          const knifeLine = new Three.Line(
            lineGeometry(data),
            new Three.LineBasicMaterial({ color: palette.selection, depthTest: false }),
          );
          knifeLine.renderOrder = 3;
          overlay.add(knifeLine);
          const knifeDots = new Three.Points(
            lineGeometry(data),
            new Three.PointsMaterial({
              color: palette.selection,
              size: 8 * blenderLineWidth(normalizeWorkspaces(doc).preferences),
              sizeAttenuation: false,
              depthTest: false,
            }),
          );
          knifeDots.renderOrder = 3;
          overlay.add(knifeDots);
        }
      }
      if (gizmo) {
        gizmo.setMode(mode);
        // viewport.showGizmos preference hides the transform gizmo.
        const showGizmos = blenderShowGizmos(normalizeWorkspaces(doc).preferences);
        gizmo.getHelper().visible = showGizmos;
        const target =
          showGizmos && !editing && !stateRef.current.sculptActive && selected
            ? nodes.get(selected)
            : undefined;
        if (target) gizmo.attach(target);
        else gizmo.detach();
      }
      // resolutionScale + viewport.quality scale the pixel ratio;
      // navigation/colour-management prefs drive orbit + tone.
      if (renderer) {
        const prefs = normalizeWorkspaces(doc).preferences;
        renderer.setPixelRatio(blenderPixelRatio(prefs, window.devicePixelRatio));
        renderer.toneMappingExposure = blenderToneExposure(prefs);
        if (orbit) {
          orbit.zoomToCursor = blenderZoomToMouse(prefs);
          const style = blenderOrbitStyle(prefs);
          orbit.screenSpacePanning = style.screenSpacePanning;
          orbit.rotateSpeed = style.rotateSpeed;
        }
      }
    };
    syncRef.current = sync;

    const resize = () => {
      if (!renderer) return;
      const { clientWidth: w, clientHeight: h } = host;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    // Theme/profile switches stamp vars on <html>; recolour the canvas.
    const themeObserver = new MutationObserver(() => sync());
    themeObserver.observe(globalThis.document.documentElement, {
      attributes: true,
      attributeFilter: ['style', 'class'],
    });

    // Sculpt stroke capture + brush ring (slice 14).
    const ringGeometry = new Three.BufferGeometry().setFromPoints(
      Array.from({ length: 48 }, (_, i) => {
        const angle = (i / 48) * Math.PI * 2;
        return new Three.Vector3(Math.cos(angle), Math.sin(angle), 0);
      }),
    );
    const brushRing = new Three.LineLoop(
      ringGeometry,
      new Three.LineBasicMaterial({ color: palette.selection, depthTest: false }),
    );
    brushRing.visible = false;
    brushRing.renderOrder = 4;
    scene.add(brushRing);
    let sculptPoints: SculptDab[] | null = null;
    let lassoPoints: SculptDab[] | null = null;
    const sculptHit = (event: PointerEvent) => {
      const state = stateRef.current;
      if (!state.sculptActive || !state.selectedId) return null;
      const node = nodes.get(state.selectedId);
      if (!node) return null;
      const rect = host.getBoundingClientRect();
      const pointer = new Three.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      const raycaster = new Three.Raycaster();
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObject(node, true)[0];
      if (!hit) return null;
      const local = node.worldToLocal(hit.point.clone());
      const worldNormal = hit.face
        ? hit.face.normal.clone().transformDirection(node.matrixWorld)
        : raycaster.ray.direction.clone().negate();
      const ahead = node.worldToLocal(hit.point.clone().add(worldNormal));
      const localNormal = ahead.sub(local).normalize();
      return {
        dab: {
          co: [local.x, local.y, local.z] as Vec3,
          normal: [localNormal.x, localNormal.y, localNormal.z] as Vec3,
          pressure: blenderDabPressure(
            normalizeWorkspaces(state.document).preferences,
            event.pressure,
          ),
          time: performance.now(),
        },
        worldPoint: hit.point,
        worldNormal,
      };
    };
    const onSculptMove = (event: PointerEvent) => {
      const state = stateRef.current;
      if (!state.sculptActive) {
        brushRing.visible = false;
        return;
      }
      const hit = sculptHit(event);
      if (hit) {
        brushRing.visible = true;
        brushRing.position.copy(hit.worldPoint);
        brushRing.lookAt(hit.worldPoint.clone().add(hit.worldNormal));
        const radius = state.sculptRadius ?? 0.5;
        brushRing.scale.set(radius, radius, radius);
      } else {
        brushRing.visible = false;
      }
      if (lassoPoints && hit) {
        const last = lassoPoints[lassoPoints.length - 1] as SculptDab;
        if (
          Math.hypot(
            hit.dab.co[0] - last.co[0],
            hit.dab.co[1] - last.co[1],
            hit.dab.co[2] - last.co[2],
          ) >
          0.01 * blenderDragThresholdScale(normalizeWorkspaces(state.document).preferences)
        ) {
          lassoPoints.push(hit.dab);
        }
      }
      if (sculptPoints && hit) {
        const last = sculptPoints[sculptPoints.length - 1] as SculptDab;
        const delta: Vec3 = [
          hit.dab.co[0] - last.co[0],
          hit.dab.co[1] - last.co[1],
          hit.dab.co[2] - last.co[2],
        ];
        if (
          Math.hypot(...delta) >
          0.005 * blenderDragThresholdScale(normalizeWorkspaces(state.document).preferences)
        ) {
          sculptPoints.push({ ...hit.dab, delta });
        }
      }
    };
    const onSculptUp = () => {
      if (lassoPoints) {
        const points = lassoPoints;
        lassoPoints = null;
        if (orbit) orbit.enabled = true;
        if (points.length >= 3) {
          const normal = points[0]?.normal ?? [0, 0, 1];
          stateRef.current.onSculptLasso?.(
            points.map((point) => point.co),
            normal as Vec3,
          );
        }
        return;
      }
      if (!sculptPoints) return;
      const points = sculptPoints;
      sculptPoints = null;
      if (orbit) orbit.enabled = true;
      if (points.length > 0) stateRef.current.onSculptStroke?.(points);
    };
    host.addEventListener('pointermove', onSculptMove);
    host.addEventListener('pointerup', onSculptUp);

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || gizmo?.dragging) return;
      const state = stateRef.current;
      if (state.sculptActive) {
        const hit = sculptHit(event);
        if (hit && event.altKey) {
          lassoPoints = [hit.dab];
          if (orbit) orbit.enabled = false;
          host.setPointerCapture(event.pointerId);
        } else if (hit) {
          sculptPoints = [hit.dab];
          if (orbit) orbit.enabled = false;
          host.setPointerCapture(event.pointerId);
        }
        return;
      }
      if (state.editMode && state.selectedId) {
        const object = state.document.objects.find((o) => o.id === state.selectedId);
        const meshData = object ? displayMesh(object) : null;
        const node = state.selectedId ? nodes.get(state.selectedId) : undefined;
        if (object && meshData && node) {
          const rect = host.getBoundingClientRect();
          if (state.knifeActive && state.onKnifePoint) {
            const pointer = new Three.Vector2(
              ((event.clientX - rect.left) / rect.width) * 2 - 1,
              -((event.clientY - rect.top) / rect.height) * 2 + 1,
            );
            const raycaster = new Three.Raycaster();
            raycaster.setFromCamera(pointer, camera);
            const hit = raycaster.intersectObject(node, true)[0];
            if (hit) {
              const local = node.worldToLocal(hit.point.clone());
              const ahead = node.worldToLocal(hit.point.clone().add(raycaster.ray.direction));
              const direction = ahead.sub(local).normalize();
              state.onKnifePoint(
                [local.x, local.y, local.z],
                [direction.x, direction.y, direction.z],
              );
            }
            return;
          }
          const additive = event.shiftKey;
          const current = state.editSelection;
          if (state.editSelectMode === 'face') {
            const pointer = new Three.Vector2(
              ((event.clientX - rect.left) / rect.width) * 2 - 1,
              -((event.clientY - rect.top) / rect.height) * 2 + 1,
            );
            const raycaster = new Three.Raycaster();
            raycaster.setFromCamera(pointer, camera);
            const hit = raycaster.intersectObject(node, true)[0];
            const triFace =
              hit?.object instanceof Three.Mesh
                ? (hit.object.geometry.userData.triFace as number[] | undefined)
                : undefined;
            const faceIndex =
              hit && hit.faceIndex != null && triFace ? triFace[hit.faceIndex] : undefined;
            if (faceIndex !== undefined) {
              const faces = additive
                ? current.faces.includes(faceIndex)
                  ? current.faces.filter((f) => f !== faceIndex)
                  : [...current.faces, faceIndex]
                : [faceIndex];
              state.onEditSelect({ ...current, faces });
            } else if (!additive) {
              state.onEditSelect({ ...current, faces: [] });
            }
            return;
          }
          // Vertex/edge: nearest in screen space.
          const projected = meshData.vertices.map((v) => {
            const world = new Three.Vector3(...v).applyMatrix4(node.matrixWorld);
            const ndc = world.project(camera);
            return {
              x: ((ndc.x + 1) / 2) * rect.width,
              y: ((1 - ndc.y) / 2) * rect.height,
              behind: ndc.z > 1,
            };
          });
          const clickX = event.clientX - rect.left;
          const clickY = event.clientY - rect.top;
          if (state.editSelectMode === 'vertex') {
            let best = -1;
            let bestDistance = 14;
            projected.forEach((point, i) => {
              if (point.behind) return;
              const distance = Math.hypot(point.x - clickX, point.y - clickY);
              if (distance < bestDistance) {
                bestDistance = distance;
                best = i;
              }
            });
            if (best >= 0) {
              const vertices = additive
                ? current.vertices.includes(best)
                  ? current.vertices.filter((v) => v !== best)
                  : [...current.vertices, best]
                : [best];
              state.onEditSelect({ ...current, vertices });
            } else if (!additive) {
              state.onEditSelect({ ...current, vertices: [] });
            }
            return;
          }
          let bestEdge: string | null = null;
          let bestDistance = 10;
          for (const [a, b] of meshEdges(meshData)) {
            const pa = projected[a] as { x: number; y: number; behind: boolean };
            const pb = projected[b] as { x: number; y: number; behind: boolean };
            if (pa.behind || pb.behind) continue;
            const dx = pb.x - pa.x;
            const dy = pb.y - pa.y;
            const t = Math.max(
              0,
              Math.min(1, ((clickX - pa.x) * dx + (clickY - pa.y) * dy) / (dx * dx + dy * dy || 1)),
            );
            const distance = Math.hypot(pa.x + t * dx - clickX, pa.y + t * dy - clickY);
            if (distance < bestDistance) {
              bestDistance = distance;
              bestEdge = `${a}-${b}`;
            }
          }
          if (bestEdge) {
            const edges = additive
              ? current.edges.includes(bestEdge)
                ? current.edges.filter((e) => e !== bestEdge)
                : [...current.edges, bestEdge]
              : [bestEdge];
            state.onEditSelect({ ...current, edges });
          } else if (!additive) {
            state.onEditSelect({ ...current, edges: [] });
          }
          return;
        }
      }
      const rect = host.getBoundingClientRect();
      const pointer = new Three.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      const raycaster = new Three.Raycaster();
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([...nodes.values()], true);
      let hit: Three.Object3D | undefined = hits[0]?.object;
      while (hit && !hit.userData.blenderId) hit = hit.parent ?? undefined;
      stateRef.current.onSelect(hit?.userData.blenderId ?? null);
    };
    host.addEventListener('pointerdown', onPointerDown);

    (async () => {
      try {
        const webgpu = new WebGPURenderer({ antialias: true });
        await webgpu.init();
        if (disposed) return;
        renderer = webgpu;
        stateRef.current.onRendererKind('webgpu');
      } catch {
        if (disposed) return;
        renderer = new Three.WebGLRenderer({ antialias: true });
        stateRef.current.onRendererKind('webgl');
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      host.appendChild(renderer.domElement);
      orbit = new OrbitControls(camera, renderer.domElement);
      orbit.target.set(0, 1, 0);
      gizmo = new TransformControls(camera, renderer.domElement);
      gizmo.addEventListener('dragging-changed', (event) => {
        if (orbit) orbit.enabled = !event.value;
      });
      gizmo.addEventListener('objectChange', () => {
        const { selectedId: selected, onTransform: emit } = stateRef.current;
        const node = selected ? nodes.get(selected) : undefined;
        if (!selected || !node) return;
        emit(selected, {
          position: node.position.toArray() as [number, number, number],
          rotation: [node.rotation.x, node.rotation.y, node.rotation.z],
          scale: node.scale.toArray() as [number, number, number],
        });
      });
      scene.add(gizmo.getHelper());
      resize();
      sync();
      const loop = () => {
        if (disposed) return;
        frame = requestAnimationFrame(loop);
        orbit?.update();
        renderer?.render(scene, camera);
      };
      loop();
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      themeObserver.disconnect();
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointermove', onSculptMove);
      host.removeEventListener('pointerup', onSculptUp);
      gizmo?.dispose();
      orbit?.dispose();
      renderer?.dispose();
      renderer?.domElement.remove();
      syncRef.current = null;
    };
    // Mount once; document/selection flow through syncRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={hostRef}
      className="relative h-full min-h-0 flex-1 overflow-hidden"
      style={{ fontSize: blenderFontSize(normalizeWorkspaces(document).preferences) }}
    />
  );
}
