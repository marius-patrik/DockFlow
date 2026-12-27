import { useEffect, useRef } from 'react';
import * as Three from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { WebGPURenderer } from 'three/webgpu';
import type { BlenderObject, BlenderSceneDocument } from '@/lib/blender/scene-types';

export type GizmoMode = 'translate' | 'rotate' | 'scale';

interface Props {
  document: BlenderSceneDocument;
  selectedId: string | null;
  gizmoMode: GizmoMode;
  onSelect: (id: string | null) => void;
  onTransform: (id: string, transform: BlenderObject['transform']) => void;
  onRendererKind: (kind: 'webgpu' | 'webgl') => void;
}

function primitiveGeometry(kind: BlenderObject['primitive']): Three.BufferGeometry {
  switch (kind) {
    case 'sphere':
      return new Three.SphereGeometry(0.5, 32, 16);
    case 'cylinder':
      return new Three.CylinderGeometry(0.5, 0.5, 1, 32);
    case 'cone':
      return new Three.ConeGeometry(0.5, 1, 32);
    case 'plane':
      return new Three.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    case 'torus':
      return new Three.TorusGeometry(0.35, 0.15, 16, 48).rotateX(Math.PI / 2);
    default:
      return new Three.BoxGeometry(1, 1, 1);
  }
}

/** Imperative three.js viewport: WebGPURenderer first (final
 * architecture), WebGLRenderer only as capability fallback with the
 * identical scene. React owns chrome; this owns canvas/buffers/gizmos. */
export function BlenderViewport({
  document,
  selectedId,
  gizmoMode,
  onSelect,
  onTransform,
  onRendererKind,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef({ document, selectedId, gizmoMode, onSelect, onTransform });
  stateRef.current = { document, selectedId, gizmoMode, onSelect, onTransform };
  const syncRef = useRef<(() => void) | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: sync reads latest via stateRef
  useEffect(() => {
    syncRef.current?.();
  }, [document, selectedId, gizmoMode]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: mount once, state via refs
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    const scene = new Three.Scene();
    scene.background = new Three.Color(0x1a1a1a);
    const camera = new Three.PerspectiveCamera(50, 1, 0.1, 1000);
    camera.position.set(7, 5, 7);
    scene.add(new Three.GridHelper(20, 20, 0x444444, 0x2c2c2c));
    scene.add(new Three.AxesHelper(2));
    scene.add(new Three.HemisphereLight(0xffffff, 0x333344, 1.2));

    let renderer: WebGPURenderer | Three.WebGLRenderer | null = null;
    let orbit: OrbitControls | null = null;
    let gizmo: TransformControls | null = null;
    let frame = 0;
    const nodes = new Map<string, Three.Object3D>();
    const assetScenes = new Map<string, Three.Object3D>();
    const loader = new GLTFLoader();

    const sync = () => {
      const { document: doc, selectedId: selected, gizmoMode: mode } = stateRef.current;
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
        node.position.set(...object.transform.position);
        node.rotation.set(...object.transform.rotation);
        node.scale.set(...object.transform.scale);
        // Rebuild children when kind/asset/colour changes.
        const signature = `${object.kind}:${object.primitive ?? ''}:${object.assetId ?? ''}:${object.color}:${object.id === selected}`;
        if (node.userData.signature !== signature) {
          node.userData.signature = signature;
          node.clear();
          if (object.kind === 'primitive') {
            const mesh = new Three.Mesh(
              primitiveGeometry(object.primitive),
              new Three.MeshStandardMaterial({
                color: object.color,
                roughness: 0.8,
                emissive: object.id === selected ? 0x332200 : 0x000000,
              }),
            );
            mesh.userData.blenderId = object.id;
            node.add(mesh);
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
          } else if (object.kind === 'light') {
            const light = new Three.PointLight(object.color, 30);
            node.add(light);
            node.add(
              new Three.Mesh(
                new Three.SphereGeometry(0.12),
                new Three.MeshBasicMaterial({ color: 0xffdd88 }),
              ),
            );
          } else if (object.kind === 'camera') {
            node.add(
              new Three.Mesh(
                new Three.ConeGeometry(0.2, 0.5, 4),
                new Three.MeshBasicMaterial({ color: 0x88aaff, wireframe: true }),
              ),
            );
          } else {
            node.add(new Three.AxesHelper(0.4));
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
      if (gizmo) {
        gizmo.setMode(mode);
        const target = selected ? nodes.get(selected) : undefined;
        if (target) gizmo.attach(target);
        else gizmo.detach();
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

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || gizmo?.dragging) return;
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
        onRendererKind('webgpu');
      } catch {
        if (disposed) return;
        renderer = new Three.WebGLRenderer({ antialias: true });
        onRendererKind('webgl');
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
      host.removeEventListener('pointerdown', onPointerDown);
      gizmo?.dispose();
      orbit?.dispose();
      renderer?.dispose();
      renderer?.domElement.remove();
      syncRef.current = null;
    };
    // Mount once; document/selection flow through syncRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={hostRef} className="relative h-full min-h-0 flex-1 overflow-hidden" />;
}
