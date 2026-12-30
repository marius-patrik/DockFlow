import { meshEdges } from '@dockflow/plugin-3d/functions/mesh-operators';
import type { Vec3 } from '@dockflow/plugin-3d/functions/scene-types';
import type { SculptDab } from '@dockflow/plugin-3d/functions/sculpt';
import {
  blenderDabPressure,
  blenderDragThresholdScale,
  normalizeWorkspaces,
} from '@dockflow/plugin-3d/functions/workspaces';
import * as Three from 'three';
import { type BlenderViewportProps, displayMesh } from './BlenderViewportMesh';

export interface BlenderViewportPointerContext {
  host: HTMLDivElement;
  scene: Three.Scene;
  camera: Three.PerspectiveCamera;
  nodes: Map<string, Three.Object3D>;
  stateRef: { current: BlenderViewportProps };
  selectionColor: string;
  setOrbitEnabled: (enabled: boolean) => void;
  isGizmoDragging: () => boolean;
}

/** Sculpt stroke capture, brush ring, knife/edit/object picking for
 * BlenderViewport; returns the listener cleanup. */
export function attachBlenderViewportPointer(ctx: BlenderViewportPointerContext): () => void {
  const { host, scene, camera, nodes, stateRef } = ctx;
  // Sculpt stroke capture + brush ring (slice 14).
  const ringGeometry = new Three.BufferGeometry().setFromPoints(
    Array.from({ length: 48 }, (_, i) => {
      const angle = (i / 48) * Math.PI * 2;
      return new Three.Vector3(Math.cos(angle), Math.sin(angle), 0);
    }),
  );
  const brushRing = new Three.LineLoop(
    ringGeometry,
    new Three.LineBasicMaterial({ color: ctx.selectionColor, depthTest: false }),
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
      ctx.setOrbitEnabled(true);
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
    ctx.setOrbitEnabled(true);
    if (points.length > 0) stateRef.current.onSculptStroke?.(points);
  };
  host.addEventListener('pointermove', onSculptMove);
  host.addEventListener('pointerup', onSculptUp);

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || ctx.isGizmoDragging()) return;
    const state = stateRef.current;
    if (state.sculptActive) {
      const hit = sculptHit(event);
      if (hit && event.altKey) {
        lassoPoints = [hit.dab];
        ctx.setOrbitEnabled(false);
        host.setPointerCapture(event.pointerId);
      } else if (hit) {
        sculptPoints = [hit.dab];
        ctx.setOrbitEnabled(false);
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
  return () => {
    host.removeEventListener('pointerdown', onPointerDown);
    host.removeEventListener('pointermove', onSculptMove);
    host.removeEventListener('pointerup', onSculptUp);
  };
}
