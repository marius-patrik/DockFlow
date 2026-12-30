import { useEffect, useRef } from 'react';
import * as Three from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { altTextFor } from '@/lib/cad/alt-text-for';
import { cadPixelRatio } from '@/lib/cad/cad-pixel-ratio';
import { cadViewportBackground } from '@/lib/cad/cad-viewport-background';
import { cadViewportEdgeColour } from '@/lib/cad/cad-viewport-edge-colour';
import { cycleColour } from '@/lib/cad/cycle-colour';
import { findAppearance } from '@/lib/cad/find-appearance';
import { focalToFov } from '@/lib/cad/focal-to-fov';
import { normalizeCadAccessibility } from '@/lib/cad/normalize-cad-accessibility';
import { normalizeCadViewport } from '@/lib/cad/normalize-cad-viewport';
import { normalizeCustomisation } from '@/lib/cad/normalize-customisation';
import { resolveAppearance } from '@/lib/cad/resolve-appearance';
import type { CadDesign, CadRecomputeResult } from '@/lib/cad-types';
import { omitUndefined } from '@/lib/omit-undefined';
export function CadViewport({
  result,
  design,
}: {
  result: CadRecomputeResult | null;
  design: CadDesign;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const meshRef = useRef<Three.Object3D | null>(null);
  const sceneRef = useRef<Three.Scene | null>(null);
  const cameraRef = useRef<Three.PerspectiveCamera | Three.OrthographicCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<Three.WebGLRenderer | null>(null);
  const gridRef = useRef<Three.GridHelper | null>(null);
  const axesRef = useRef<Three.AxesHelper | null>(null);
  const groundRef = useRef<Three.Mesh | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const renderer = new Three.WebGLRenderer({ antialias: true });
    renderer.localClippingEnabled = true;
    renderer.shadowMap.enabled = true;
    rendererRef.current = renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);
    const scene = new Three.Scene();
    scene.background = new Three.Color(0x18181b);
    sceneRef.current = scene;
    const camera = new Three.PerspectiveCamera(45, 1, 0.1, 10000);
    camera.position.set(90, -110, 80);
    camera.up.set(0, 0, 1);
    const controls = new OrbitControls(camera, renderer.domElement);
    cameraRef.current = camera;
    controlsRef.current = controls;
    controls.enableDamping = true;
    scene.add(new Three.AmbientLight(0xffffff, 0.7));
    const sun = new Three.DirectionalLight(0xffffff, 1.6);
    sun.position.set(80, -60, 140);
    scene.add(sun);
    const grid = new Three.GridHelper(200, 20, 0x3f3f46, 0x27272a);
    grid.rotation.x = Math.PI / 2;
    gridRef.current = grid;
    scene.add(grid);
    const axes = new Three.AxesHelper(60);
    axesRef.current = axes;
    scene.add(axes);
    const ground = new Three.Mesh(
      new Three.PlaneGeometry(400, 400),
      new Three.ShadowMaterial({ opacity: 0.25 }),
    );
    ground.receiveShadow = true;
    ground.visible = false;
    groundRef.current = ground;
    scene.add(ground);
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = host;
      if (w === 0 || h === 0) return;
      renderer.setSize(w, h);
      const active = cameraRef.current ?? camera;
      if (active instanceof Three.PerspectiveCamera) active.aspect = w / h;
      active.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    let frame = 0;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      controls.update();
      renderer.render(scene, cameraRef.current ?? camera);
    };
    loop();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      renderer.dispose();
      host.removeChild(renderer.domElement);
      sceneRef.current = null;
      meshRef.current = null;
    };
  }, []);

  // Viewport (§2): pose, camera mode/focal, background, grid/origin/
  // ground, orbit mode from design.viewport.
  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const controls = controlsRef.current;
    if (!scene || !renderer || !controls) return;
    const viewport = normalizeCadViewport(design.viewport);
    const prefs = normalizeCustomisation(design.customisation).preferences;
    scene.background = new Three.Color(cadViewportBackground(prefs, viewport.background));
    renderer.setPixelRatio(cadPixelRatio(prefs, window.devicePixelRatio));
    if (gridRef.current) gridRef.current.visible = viewport.gridVisible;
    if (axesRef.current) axesRef.current.visible = viewport.originVisible;
    if (groundRef.current) groundRef.current.visible = viewport.groundVisible;
    controls.autoRotate = viewport.orbitMode === 'turntable';
    controls.maxPolarAngle = viewport.orbitMode === 'constrained' ? Math.PI / 2 : Math.PI;
    const host = hostRef.current;
    const aspect = host && host.clientHeight > 0 ? host.clientWidth / host.clientHeight : 1;
    const { pose } = viewport;
    const position = new Three.Vector3(
      pose.target[0] + pose.direction[0] * pose.distance,
      pose.target[1] + pose.direction[1] * pose.distance,
      pose.target[2] + pose.direction[2] * pose.distance,
    );
    let camera = cameraRef.current;
    if (viewport.cameraMode === 'orthographic') {
      const half = pose.distance / 2;
      const ortho =
        camera instanceof Three.OrthographicCamera
          ? camera
          : new Three.OrthographicCamera(-half * aspect, half * aspect, half, -half, 0.1, 10000);
      ortho.left = -half * aspect;
      ortho.right = half * aspect;
      ortho.top = half;
      ortho.bottom = -half;
      camera = ortho;
    } else {
      const persp =
        camera instanceof Three.PerspectiveCamera
          ? camera
          : new Three.PerspectiveCamera(45, aspect, 0.1, 10000);
      persp.fov = focalToFov(viewport.focalLength);
      persp.aspect = aspect;
      camera = persp;
    }
    camera.position.copy(position);
    camera.up.set(pose.up[0], pose.up[1], pose.up[2]);
    camera.updateProjectionMatrix();
    cameraRef.current = camera;
    controls.object = camera;
    controls.target.set(pose.target[0], pose.target[1], pose.target[2]);
    controls.update();
  }, [design.viewport, design.customisation]);

  // Appearance (§10): the viewport renders the same resolved PBR
  // appearance agents read via cad.resolveAppearance — body material,
  // per-face overrides as geometry groups, decal + canvas planes.
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (meshRef.current) {
      scene.remove(meshRef.current);
      meshRef.current.traverse((object) => {
        if (object instanceof Three.Mesh) object.geometry.dispose();
      });
      meshRef.current = null;
    }
    const group = new Three.Group();
    const toMaterial = (appearanceId: string | undefined, faceIndex?: number) => {
      const appearance =
        faceIndex !== undefined
          ? resolveAppearance(design, faceIndex)
          : (findAppearance(design, appearanceId) ?? resolveAppearance(design));
      const texture = appearance.texture?.image.startsWith('data:')
        ? new Three.TextureLoader().load(appearance.texture.image)
        : undefined;
      if (texture && appearance.texture) {
        texture.wrapS = Three.RepeatWrapping;
        texture.wrapT = Three.RepeatWrapping;
        texture.repeat.setScalar(appearance.texture.scale);
        texture.rotation = (appearance.texture.rotation * Math.PI) / 180;
        texture.center.set(0.5, 0.5);
      }
      const viewport = normalizeCadViewport(design.viewport);
      const clippingPlanes = viewport.sectionEnabled
        ? [
            new Three.Plane(
              new Three.Vector3(
                viewport.sectionAxis === 'x' ? 1 : 0,
                viewport.sectionAxis === 'y' ? 1 : 0,
                viewport.sectionAxis === 'z' ? 1 : 0,
              ).multiplyScalar(viewport.sectionFlipped ? 1 : -1),
              viewport.sectionFlipped ? -viewport.sectionOffset : viewport.sectionOffset,
            ),
          ]
        : undefined;
      return new Three.MeshStandardMaterial(
        omitUndefined({
          color: new Three.Color(
            viewport.componentColourCycling ? cycleColour(0) : appearance.color,
          ),
          wireframe: viewport.displayStyle.startsWith('wireframe'),
          clippingPlanes,
          metalness: appearance.metalness,
          roughness: appearance.roughness,
          envMapIntensity: appearance.reflectivity,
          transparent: (appearance.opacity ?? 1) * viewport.bodyOpacity < 1,
          opacity: (appearance.opacity ?? 1) * viewport.bodyOpacity,
          map: texture,
          bumpMap: texture,
          bumpScale: appearance.texture?.bumpScale ?? 0,
        }),
      );
    };
    if (result && result.mesh.indices.length > 0) {
      const geometry = new Three.BufferGeometry();
      geometry.setAttribute('position', new Three.Float32BufferAttribute(result.mesh.positions, 3));
      geometry.setIndex(result.mesh.indices);
      geometry.computeVertexNormals();
      // Planar UVs (XY, 100 mm per tile) so appearance textures render.
      const positions = result.mesh.positions;
      const uvs = new Float32Array((positions.length / 3) * 2);
      for (let vertex = 0; vertex < positions.length / 3; vertex++) {
        uvs[vertex * 2] = (positions[vertex * 3] ?? 0) / 100;
        uvs[vertex * 2 + 1] = (positions[vertex * 3 + 1] ?? 0) / 100;
      }
      geometry.setAttribute('uv', new Three.BufferAttribute(uvs, 2));
      const overrides = design.faceAppearanceIds ?? {};
      const overrideFaces = Object.keys(overrides)
        .map(Number)
        .filter((face) => face * 3 < result.mesh.indices.length);
      if (overrideFaces.length > 0 && result.mesh.indices.length <= 60000) {
        const materials = [toMaterial(undefined)];
        const materialIndex = new Map<string, number>();
        for (const face of overrideFaces) {
          const id = overrides[String(face)];
          if (id === undefined) continue;
          if (!materialIndex.has(id)) {
            materialIndex.set(id, materials.length);
            materials.push(toMaterial(id, face));
          }
        }
        const triangles = result.mesh.indices.length / 3;
        for (let face = 0; face < triangles; face++) {
          geometry.addGroup(face * 3, 3, materialIndex.get(overrides[String(face)] ?? '') ?? 0);
        }
        group.add(new Three.Mesh(geometry, materials));
      } else {
        group.add(new Three.Mesh(geometry, toMaterial(undefined)));
      }
      const viewport = normalizeCadViewport(design.viewport);
      if (
        viewport.displayStyle === 'shaded-edges' ||
        viewport.displayStyle === 'wireframe-hidden'
      ) {
        const edges = new Three.LineSegments(
          new Three.EdgesGeometry(
            geometry,
            viewport.hiddenLineQuality === 'high'
              ? 10
              : viewport.hiddenLineQuality === 'low'
                ? 45
                : 25,
          ),
          new Three.LineBasicMaterial({
            color: cadViewportEdgeColour(normalizeCustomisation(design.customisation).preferences),
          }),
        );
        group.add(edges);
      }
    }
    const loader = new Three.TextureLoader();
    for (const decal of design.decals ?? []) {
      const texture = decal.image.startsWith('data:') ? loader.load(decal.image) : undefined;
      const plane = new Three.Mesh(
        new Three.PlaneGeometry(decal.scale, decal.scale),
        new Three.MeshBasicMaterial(
          omitUndefined({
            map: texture,
            color: texture ? 0xffffff : 0xf59e0b,
            transparent: true,
            opacity: decal.opacity,
            side: Three.DoubleSide,
            depthWrite: false,
          }),
        ),
      );
      plane.position.set(...decal.position);
      plane.lookAt(
        decal.position[0] + decal.normal[0],
        decal.position[1] + decal.normal[1],
        decal.position[2] + decal.normal[2],
      );
      plane.rotateZ((decal.rotation * Math.PI) / 180);
      group.add(plane);
    }
    for (const canvas of design.canvases ?? []) {
      if (canvas.visible === false) continue;
      const texture = canvas.image.startsWith('data:') ? loader.load(canvas.image) : undefined;
      const plane = new Three.Mesh(
        new Three.PlaneGeometry(canvas.width, canvas.width * 0.75),
        new Three.MeshBasicMaterial(
          omitUndefined({
            map: texture,
            color: texture ? 0xffffff : 0x64748b,
            transparent: true,
            opacity: canvas.opacity,
            side: Three.DoubleSide,
            depthWrite: false,
          }),
        ),
      );
      plane.position.set(...canvas.origin);
      if (canvas.plane === 'XZ') plane.rotation.x = -Math.PI / 2;
      if (canvas.plane === 'YZ') plane.rotation.y = Math.PI / 2;
      group.add(plane);
    }
    scene.add(group);
    meshRef.current = group;
  }, [result, design]);

  return (
    <div
      ref={hostRef}
      className="min-h-0 flex-1"
      role="img"
      aria-label={altTextFor(
        normalizeCadAccessibility(design.accessibility),
        'design',
        '',
        'CAD viewport',
      )}
    />
  );
}
