import { useEffect, useRef } from 'react';
import * as Three from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { WebGPURenderer } from 'three/webgpu';
import { activeWorld } from '@/lib/blender/active-world';
import { compositePaintChannel } from '@/lib/blender/composite-paint-channel';
import { effectiveMaterial } from '@/lib/blender/effective-material';
import { evaluateTransform } from '@/lib/blender/evaluate-transform';
import { evaluateWorld } from '@/lib/blender/evaluate-world';
import { linearToHex } from '@/lib/blender/linear-to-hex';
import { materialViewportParams } from '@/lib/blender/material-viewport-params';
import { meshEdges } from '@/lib/blender/mesh-operators';
import { metaballBounds } from '@/lib/blender/metaball-bounds';
import { metaballFamily } from '@/lib/blender/metaball-family';
import { normalizeMaterials } from '@/lib/blender/normalize-materials';
import { normalizePointCloud } from '@/lib/blender/normalize-point-cloud';
import { sampleSpline } from '@/lib/blender/sample-spline';
import type { BlenderMesh, Vec3 } from '@/lib/blender/scene-types';
import {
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
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import type { BlenderViewportProps } from './BlenderViewportMesh';
import { attachBlenderViewportPointer } from './BlenderViewportPointer';
import { displayMesh } from './display-mesh';
import { evaluatedMesh } from './evaluated-mesh';
import { meshGeometry } from './mesh-geometry';
import { particleViewportObjects } from './particle-viewport-objects';
import { sceneObjectHelper } from './scene-object-helpers';
import { viewportPalette } from './viewport-palette';

export type {
  BlenderViewportProps,
  EditSelection,
  EditSelectMode,
  GizmoMode,
} from './BlenderViewportMesh';
export { displayMesh } from './display-mesh';

/** Imperative three.js viewport: WebGPURenderer first (final
 * architecture), WebGLRenderer only as capability fallback with the
 * identical scene. React owns chrome; this owns canvas/buffers/gizmos. */
export function BlenderViewport(props: BlenderViewportProps) {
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
        const signature = `${stateRef.current.particleFrame ?? 30}:${particleSignature}:${editing}:${familySignature}:${latticeSignature}:${volumeSignature}:${JSON.stringify(object.curve ?? null)}:${JSON.stringify(object.surface ?? null)}:${JSON.stringify(object.kind === 'greasePencil' ? (doc.greasePencils ?? object.greasePencil ?? null) : null)}:${JSON.stringify(object.empty ?? object.light ?? object.camera ?? object.speaker ?? null)}:${JSON.stringify(object.modifiers ?? [])}:${object.kind}:${object.primitive ?? ''}:${object.assetId ?? ''}:${object.color}:${JSON.stringify(object.materialSlots ?? [])}:${JSON.stringify(doc.materials ?? [])}:${JSON.stringify(doc.images ?? [])}:${object.id === selected}:${object.id === selected ? (stateRef.current.paintWeightGroup ?? '') : ''}:${palette.selection}:${palette.lightHelper}:${palette.cameraHelper}`;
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
        if ('toneMappingExposure' in renderer)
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

    const detachPointer = attachBlenderViewportPointer({
      host,
      scene,
      camera,
      nodes,
      stateRef,
      selectionColor: palette.selection,
      setOrbitEnabled: (enabled) => {
        if (orbit) orbit.enabled = enabled;
      },
      isGizmoDragging: () => gizmo?.dragging ?? false,
    });

    fireAndForget(
      'initialise Blender viewport renderer',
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
      })(),
    );

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      themeObserver.disconnect();
      detachPointer();
      gizmo?.dispose();
      orbit?.dispose();
      renderer?.dispose();
      renderer?.domElement.remove();
      syncRef.current = null;
    };
    // Mount once; document/selection flow through syncRef.
  }, []);

  return (
    <div
      ref={hostRef}
      className="relative h-full min-h-0 flex-1 overflow-hidden"
      style={{ fontSize: blenderFontSize(normalizeWorkspaces(document).preferences) }}
    />
  );
}
