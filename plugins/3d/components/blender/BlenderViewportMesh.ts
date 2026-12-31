import { themeColorHex } from '@dockflow/lib/theme';
import * as Three from 'three';
import { evaluateCurveMesh } from '../../functions/evaluate-curve';
import { evaluateMetaballFamilyMesh } from '../../functions/evaluate-metaball';
import { evaluateModifiers } from '../../functions/evaluate-modifiers';
import { evaluateSurfaceMesh } from '../../functions/evaluate-surface';
import { evaluateVolumeMesh } from '../../functions/evaluate-volume';
import { greasePencilMesh } from '../../functions/grease-pencil';
import { faceNormal } from '../../functions/mesh-operators';
import { weightToColor } from '../../functions/paint';
import { evaluateParticleSystem } from '../../functions/particles';
import { primitiveMesh } from '../../functions/primitive-mesh';
import type {
  BlenderMesh,
  BlenderObject,
  BlenderSceneDocument,
  Vec3,
} from '../../functions/scene-types';
import type { SculptDab } from '../../functions/sculpt';
export type GizmoMode = 'translate' | 'rotate' | 'scale';
export type EditSelectMode = 'vertex' | 'edge' | 'face';

export interface EditSelection {
  vertices: number[];
  edges: string[];
  faces: number[];
}

export interface BlenderViewportProps {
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

/** Grease pencil data lives on document.greasePencils (server
 * operators mutate that list); an object of kind 'greasePencil' only
 * references it, by embedded id or its own id/name. Embedded data is
 * the fallback for documents saved before the document-level list. */
function greasePencilDisplayMesh(
  object: BlenderObject,
  document?: BlenderSceneDocument,
): BlenderMesh | null {
  const data =
    document?.greasePencils?.find(
      (entry) =>
        entry.id === object.greasePencil?.id ||
        entry.id === object.id ||
        entry.name === object.name,
    ) ?? object.greasePencil;
  return data ? greasePencilMesh(data, 1, true) : null;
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
            : object.kind === 'greasePencil'
              ? greasePencilDisplayMesh(object, document)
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

export const FACE_SET_TINTS: Vec3[] = [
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

export function meshGeometry(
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
export function viewportPalette() {
  // THREE.Color rejects 8-digit alpha hex (#ffffff1a); canvas palette
  // colours are opaque, so strip the alpha channel themeColorHex keeps.
  const v = (name: string, fallback: string) =>
    themeColorHex(name, fallback).replace(/^#([0-9a-f]{6})[0-9a-f]{2}$/i, '#$1');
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
export function particleViewportObjects(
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
