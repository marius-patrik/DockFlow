import * as Three from 'three';
import { cameraFrustumCorners } from '@/lib/blender/camera-frustum-corners';
import { defaultCamera } from '@/lib/blender/default-camera';
import { defaultEmpty } from '@/lib/blender/default-empty';
import { defaultLight } from '@/lib/blender/default-light';
import { defaultSpeaker } from '@/lib/blender/default-speaker';
import { emptyHelperSegments } from '@/lib/blender/empty-helper-segments';
import { lightHelperSegments } from '@/lib/blender/light-helper-segments';
import type { BlenderObject, BlenderSceneDocument, Vec3 } from '@/lib/blender/scene-types';

/** Viewport helpers for empty/light/camera/speaker objects (slice
 * 12): line-segment outlines from the pure scene-objects geometry,
 * real three.js lights matching the light data, camera frustum, and
 * the empty-image billboard plane. Colours come from the caller
 * (theme palette + selection), never hard-coded here. */

export interface SceneObjectPalette {
  selection: string;
  lightHelper: string;
  cameraHelper: string;
  foreground: string;
}

function lineSegments(points: Vec3[], color: string, objectId: string): Three.LineSegments {
  const geometry = new Three.BufferGeometry();
  geometry.setAttribute(
    'position',
    new Three.Float32BufferAttribute(
      points.flatMap((point) => point),
      3,
    ),
  );
  const lines = new Three.LineSegments(geometry, new Three.LineBasicMaterial({ color }));
  lines.userData.blenderId = objectId;
  return lines;
}

function rectSegments(corners: Vec3[]): Vec3[] {
  return [
    corners[0] as Vec3,
    corners[1] as Vec3,
    corners[1] as Vec3,
    corners[2] as Vec3,
    corners[2] as Vec3,
    corners[3] as Vec3,
    corners[3] as Vec3,
    corners[0] as Vec3,
  ];
}

export function sceneObjectHelper(
  object: BlenderObject,
  document: BlenderSceneDocument,
  selected: boolean,
  palette: SceneObjectPalette,
): Three.Object3D {
  const group = new Three.Group();
  const helperColor = selected ? palette.selection : object.color;
  switch (object.kind) {
    case 'empty': {
      const empty = object.empty ?? defaultEmpty();
      group.add(lineSegments(emptyHelperSegments(empty), helperColor, object.id));
      if (empty.displayType === 'image' && empty.imageAssetId) {
        const asset = document.assets[empty.imageAssetId];
        if (asset) {
          const texture = new Three.TextureLoader().load(
            `data:${asset.mime};base64,${asset.dataBase64}`,
          );
          texture.colorSpace = Three.SRGBColorSpace;
          const plane = new Three.Mesh(
            new Three.PlaneGeometry(empty.displaySize, empty.displaySize),
            new Three.MeshBasicMaterial({
              map: texture,
              transparent: true,
              opacity: empty.imageOpacity,
              side: Three.DoubleSide,
              depthTest: empty.imageDepth !== 'front',
              depthWrite: empty.imageDepth === 'default',
            }),
          );
          plane.position.set(
            empty.imageOffset[0] * empty.displaySize,
            empty.imageOffset[1] * empty.displaySize,
            0,
          );
          plane.renderOrder =
            empty.imageDepth === 'front' ? 10 : empty.imageDepth === 'back' ? -1 : 0;
          plane.userData.blenderId = object.id;
          group.add(plane);
        }
      }
      return group;
    }
    case 'light': {
      const light = object.light ?? defaultLight();
      // Real light matching the data: sun is directional, spot/point
      // intensity is radiant intensity (energy over solid angle),
      // area approximates with a point at its centre (RectAreaLight
      // needs a uniforms library the WebGPU path does not carry).
      if (light.type === 'sun') {
        const sun = new Three.DirectionalLight(light.color, light.energy);
        sun.target.position.set(0, 0, -1);
        group.add(sun, sun.target);
      } else if (light.type === 'spot') {
        const solidAngle = 2 * Math.PI * (1 - Math.cos(light.spotSize / 2));
        const spot = new Three.SpotLight(
          light.color,
          light.energy / Math.max(solidAngle, 1e-6),
          light.useCustomDistance ? light.cutoffDistance : 0,
          light.spotSize / 2,
          light.spotBlend,
        );
        spot.target.position.set(0, 0, -1);
        group.add(spot, spot.target);
      } else {
        const point = new Three.PointLight(
          light.color,
          light.energy / (4 * Math.PI),
          light.useCustomDistance ? light.cutoffDistance : 0,
        );
        group.add(point);
      }
      group.add(
        lineSegments(
          lightHelperSegments(light),
          selected ? palette.selection : palette.lightHelper,
          object.id,
        ),
      );
      return group;
    }
    case 'camera': {
      const camera = object.camera ?? defaultCamera();
      const { near, far } = cameraFrustumCorners(camera);
      const segments = [
        ...rectSegments(near),
        ...rectSegments(far),
        ...near.flatMap((corner, i) => [corner, far[i] as Vec3]),
        // Up triangle on the far rect, Blender-style.
        far[3] as Vec3,
        [
          ((far[2] as Vec3)[0] + (far[3] as Vec3)[0]) / 2,
          (far[2] as Vec3)[1] + Math.abs((far[2] as Vec3)[1] - (far[1] as Vec3)[1]) * 0.25,
          (far[2] as Vec3)[2],
        ] as Vec3,
        [
          ((far[2] as Vec3)[0] + (far[3] as Vec3)[0]) / 2,
          (far[2] as Vec3)[1] + Math.abs((far[2] as Vec3)[1] - (far[1] as Vec3)[1]) * 0.25,
          (far[2] as Vec3)[2],
        ] as Vec3,
        far[2] as Vec3,
      ];
      group.add(
        lineSegments(segments, selected ? palette.selection : palette.cameraHelper, object.id),
      );
      return group;
    }
    case 'speaker': {
      const speaker = object.speaker ?? defaultSpeaker();
      const length = 1;
      const radius = Math.tan(Math.min(speaker.coneOuterAngle, Math.PI * 0.9) / 2) * length;
      const segments: Vec3[] = [];
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const b = ((i + 1) / 24) * Math.PI * 2;
        segments.push(
          [Math.cos(a) * radius, Math.sin(a) * radius, -length],
          [Math.cos(b) * radius, Math.sin(b) * radius, -length],
        );
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        segments.push([0, 0, 0], [Math.cos(a) * radius, Math.sin(a) * radius, -length]);
      }
      group.add(lineSegments(segments, helperColor, object.id));
      const body = new Three.Mesh(
        new Three.SphereGeometry(0.09),
        new Three.MeshBasicMaterial({
          color: speaker.muted ? palette.foreground : helperColor,
          wireframe: true,
        }),
      );
      body.userData.blenderId = object.id;
      group.add(body);
      return group;
    }
    default:
      return group;
  }
}
