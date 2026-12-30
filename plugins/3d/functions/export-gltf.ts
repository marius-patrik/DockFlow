import { deflateSync } from 'node:zlib';
import { cameraFieldOfView } from './camera-field-of-view';
import { compositePaintChannel } from './composite-paint-channel';
import { defaultCamera } from './default-camera';
import { defaultLight } from './default-light';
import { effectiveMaterial } from './effective-material';
import { evaluateCurveMesh } from './evaluate-curve-mesh';
import { evaluateMetaballFamilyMesh } from './evaluate-metaball-family-mesh';
import { evaluateModifiers } from './evaluate-modifiers';
import { evaluateSurfaceMesh } from './evaluate-surface-mesh';
import { evaluateTransform } from './evaluate-transform';
import { evaluateVolumeMesh } from './evaluate-volume-mesh';
import { greasePencilMesh } from './grease-pencil';
import { materialToGltf } from './material-to-gltf';
import { faceNormal } from './mesh-operators';
import { normalizeMaterials } from './normalize-materials';
import { normalizePointCloud } from './normalize-point-cloud';
import { primitiveMesh } from './primitive-mesh';
import type { BlenderMesh, BlenderSceneDocument, PrimitiveKind, Vec3 } from './scene-types';
import { normalizeUvData } from './uv-unwrap';

/** Server-side glTF 2.0 export of the scene document: primitives become
 * real indexed meshes (unit geometry, node transform carries placement),
 * cameras/lights/empties become nodes, imported mesh assets are inlined
 * as their original glTF scene under a wrapper node when they are JSON. */

/** glTF 2.0 attribute and extension names are spec-fixed strings. */
const GLTF_POSITION = 'POSITION';
const GLTF_NORMAL = 'NORMAL';
const GLTF_TEXCOORD_0 = 'TEXCOORD_0';
const GLTF_COLOR_0 = 'COLOR_0';
const GLTF_KHR_LIGHTS_PUNCTUAL = 'KHR_lights_punctual';

type Geometry = {
  positions: number[];
  normals: number[];
  indices: number[];
  uvs?: number[];
  /** Material slot per triangle (slice 21). */
  triSlots?: number[];
};

function boxGeometry(): Geometry {
  const faces: Array<{ n: Vec3; c: Vec3[] }> = [
    {
      n: [0, 0, 1],
      c: [
        [-0.5, -0.5, 0.5],
        [0.5, -0.5, 0.5],
        [0.5, 0.5, 0.5],
        [-0.5, 0.5, 0.5],
      ],
    },
    {
      n: [0, 0, -1],
      c: [
        [0.5, -0.5, -0.5],
        [-0.5, -0.5, -0.5],
        [-0.5, 0.5, -0.5],
        [0.5, 0.5, -0.5],
      ],
    },
    {
      n: [1, 0, 0],
      c: [
        [0.5, -0.5, 0.5],
        [0.5, -0.5, -0.5],
        [0.5, 0.5, -0.5],
        [0.5, 0.5, 0.5],
      ],
    },
    {
      n: [-1, 0, 0],
      c: [
        [-0.5, -0.5, -0.5],
        [-0.5, -0.5, 0.5],
        [-0.5, 0.5, 0.5],
        [-0.5, 0.5, -0.5],
      ],
    },
    {
      n: [0, 1, 0],
      c: [
        [-0.5, 0.5, 0.5],
        [0.5, 0.5, 0.5],
        [0.5, 0.5, -0.5],
        [-0.5, 0.5, -0.5],
      ],
    },
    {
      n: [0, -1, 0],
      c: [
        [-0.5, -0.5, -0.5],
        [0.5, -0.5, -0.5],
        [0.5, -0.5, 0.5],
        [-0.5, -0.5, 0.5],
      ],
    },
  ];
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  faces.forEach((face, i) => {
    for (const corner of face.c) {
      positions.push(...corner);
      normals.push(...face.n);
    }
    const b = i * 4;
    indices.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  return { positions, normals, indices };
}

function parametricGeometry(
  point: (u: number, v: number) => Vec3,
  nu: number,
  nv: number,
): Geometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const p = point(i / nu, j / nv);
      positions.push(...p);
      const len = Math.hypot(p[0], p[1], p[2]) || 1;
      normals.push(p[0] / len, p[1] / len, p[2] / len);
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      const b = a + nu + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return { positions, normals, indices };
}

function primitiveGeometry(kind: PrimitiveKind): Geometry {
  switch (kind) {
    case 'cube':
      return boxGeometry();
    case 'plane':
      return parametricGeometry((u, v) => [u - 0.5, 0, v - 0.5], 1, 1);
    case 'sphere':
      return parametricGeometry(
        (u, v) => {
          const theta = u * Math.PI * 2;
          const phi = v * Math.PI;
          return [
            0.5 * Math.sin(phi) * Math.cos(theta),
            0.5 * Math.cos(phi),
            0.5 * Math.sin(phi) * Math.sin(theta),
          ];
        },
        24,
        16,
      );
    case 'cylinder':
      return parametricGeometry(
        (u, v) => {
          const theta = u * Math.PI * 2;
          return [0.5 * Math.cos(theta), v - 0.5, 0.5 * Math.sin(theta)];
        },
        24,
        1,
      );
    case 'cone':
      return parametricGeometry(
        (u, v) => {
          const theta = u * Math.PI * 2;
          const r = 0.5 * (1 - v);
          return [r * Math.cos(theta), v - 0.5, r * Math.sin(theta)];
        },
        24,
        1,
      );
    case 'torus':
      return parametricGeometry(
        (u, v) => {
          const theta = u * Math.PI * 2;
          const phi = v * Math.PI * 2;
          const r = 0.35 + 0.15 * Math.cos(phi);
          return [r * Math.cos(theta), 0.15 * Math.sin(phi), r * Math.sin(theta)];
        },
        32,
        16,
      );
  }
}

/** Edited mesh -> indexed triangles; flat shading splits vertices per
 * face, smooth shading shares them with averaged normals. When the
 * mesh has UV maps, corners split per face and TEXCOORD_0 carries
 * the render UV map (V flipped to glTF image space). */
function meshGeometry(mesh: BlenderMesh): Geometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const uvData = mesh.uv?.maps?.length ? normalizeUvData(mesh) : null;
  const renderMap = uvData?.maps[uvData.renderIndex];
  if (mesh.shadeSmooth && !renderMap) {
    const accumulated = mesh.vertices.map((): Vec3 => [0, 0, 0]);
    for (const face of mesh.faces) {
      const n = faceNormal(mesh, face);
      for (const v of face) {
        const a = accumulated[v] as Vec3;
        a[0] += n[0];
        a[1] += n[1];
        a[2] += n[2];
      }
    }
    mesh.vertices.forEach((v, i) => {
      positions.push(...v);
      const a = accumulated[i] as Vec3;
      const len = Math.hypot(a[0], a[1], a[2]) || 1;
      normals.push(a[0] / len, a[1] / len, a[2] / len);
    });
    const triSlots: number[] = [];
    mesh.faces.forEach((face, faceIndex) => {
      for (let i = 1; i < face.length - 1; i++) {
        indices.push(face[0] as number, face[i] as number, face[i + 1] as number);
        triSlots.push(mesh.faceMaterialIndices?.[faceIndex] ?? 0);
      }
    });
    return { positions, normals, indices, triSlots };
  }
  const accumulated = mesh.shadeSmooth ? mesh.vertices.map((): Vec3 => [0, 0, 0]) : null;
  if (accumulated) {
    for (const face of mesh.faces) {
      const n = faceNormal(mesh, face);
      for (const v of face) {
        const a = accumulated[v] as Vec3;
        a[0] += n[0];
        a[1] += n[1];
        a[2] += n[2];
      }
    }
  }
  const uvs: number[] = [];
  const triSlots: number[] = [];
  mesh.faces.forEach((face, faceIndex) => {
    const n = faceNormal(mesh, face);
    const base = positions.length / 3;
    face.forEach((v, corner) => {
      positions.push(...(mesh.vertices[v] as Vec3));
      if (accumulated) {
        const a = accumulated[v] as Vec3;
        const len = Math.hypot(a[0], a[1], a[2]) || 1;
        normals.push(a[0] / len, a[1] / len, a[2] / len);
      } else {
        normals.push(...n);
      }
      if (renderMap) {
        const uv = renderMap.uvs[faceIndex]?.[corner] ?? [0, 0];
        uvs.push(uv[0], 1 - uv[1]);
      }
    });
    for (let i = 1; i < face.length - 1; i++) {
      indices.push(base, base + i, base + i + 1);
      triSlots.push(mesh.faceMaterialIndices?.[faceIndex] ?? 0);
    }
  });
  return renderMap
    ? { positions, normals, indices, uvs, triSlots }
    : { positions, normals, indices, triSlots };
}

function hexToLinearRgba(hex: string): [number, number, number, number] {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return [channel((n >> 16) & 255), channel((n >> 8) & 255), channel(n & 255), 1];
}

function eulerToQuaternion([x, y, z]: Vec3): [number, number, number, number] {
  const cx = Math.cos(x / 2);
  const sx = Math.sin(x / 2);
  const cy = Math.cos(y / 2);
  const sy = Math.sin(y / 2);
  const cz = Math.cos(z / 2);
  const sz = Math.sin(z / 2);
  return [
    sx * cy * cz + cx * sy * sz,
    cx * sy * cz - sx * cy * sz,
    cx * cy * sz + sx * sy * cz,
    cx * cy * cz - sx * sy * sz,
  ];
}

/** Minimal RGBA PNG encoder (slice 23 texture embedding). */
function encodePngRgba(width: number, height: number, pixels: Uint8Array): Buffer {
  const crcTable = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c;
  }
  const crc = (buf: Buffer): number => {
    let c = 0xffffffff;
    for (const byte of buf) c = (crcTable[(c ^ byte) & 0xff] as number) ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer): Buffer => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, 'ascii');
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, tail]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0;
    raw.set(pixels.subarray(y * width * 4, (y + 1) * width * 4), y * (1 + width * 4) + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

export function exportGltf(document: BlenderSceneDocument, name: string): string {
  const bufferChunks: Buffer[] = [];
  const bufferViews: unknown[] = [];
  const accessors: unknown[] = [];
  const meshes: unknown[] = [];
  const materials: unknown[] = [];
  const gltfImages: unknown[] = [];
  const gltfTextures: unknown[] = [];
  const textureByMaterial = new Map<string, number>();
  let offset = 0;
  const addBuffer = (data: Buffer, target: number) => {
    const pad = (4 - (offset % 4)) % 4;
    if (pad) {
      bufferChunks.push(Buffer.alloc(pad));
      offset += pad;
    }
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: data.length, target });
    bufferChunks.push(data);
    offset += data.length;
    return bufferViews.length - 1;
  };
  const meshIndexByObject = new Map<string, number>();
  for (const object of document.objects) {
    const curveMesh =
      object.kind === 'curve' && object.curve
        ? evaluateCurveMesh(object.curve)
        : object.kind === 'surface' && object.surface
          ? evaluateSurfaceMesh(object.surface)
          : object.kind === 'metaball'
            ? evaluateMetaballFamilyMesh(document, object, true)
            : object.kind === 'volume' && object.volume
              ? evaluateVolumeMesh(object.volume)
              : null;
    if (!object.mesh && !curveMesh && (object.kind !== 'primitive' || !object.primitive)) continue;
    const baseMesh =
      object.mesh ?? curveMesh ?? (object.primitive ? primitiveMesh(object.primitive) : null);
    const geometry =
      baseMesh && (object.modifiers?.length ?? 0) > 0
        ? meshGeometry(
            evaluateModifiers(baseMesh, object.modifiers, {
              object,
              objects: document.objects,
              document,
            }),
          )
        : baseMesh
          ? meshGeometry(baseMesh)
          : primitiveGeometry(object.primitive as PrimitiveKind);
    const posView = addBuffer(Buffer.from(new Float32Array(geometry.positions).buffer), 34962);
    const normView = addBuffer(Buffer.from(new Float32Array(geometry.normals).buffer), 34962);
    const uvView = geometry.uvs
      ? addBuffer(Buffer.from(new Float32Array(geometry.uvs).buffer), 34962)
      : null;
    const posAccessor = accessors.length;
    const min: Vec3 = [Infinity, Infinity, Infinity];
    const max: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < geometry.positions.length; i += 3) {
      for (let axis = 0; axis < 3; axis++) {
        const value = geometry.positions[i + axis] as number;
        min[axis] = Math.min(min[axis] as number, value);
        max[axis] = Math.max(max[axis] as number, value);
      }
    }
    accessors.push({
      bufferView: posView,
      componentType: 5126,
      count: geometry.positions.length / 3,
      type: 'VEC3',
      min,
      max,
    });
    accessors.push({
      bufferView: normView,
      componentType: 5126,
      count: geometry.normals.length / 3,
      type: 'VEC3',
    });
    let uvAccessor: number | null = null;
    if (uvView !== null && geometry.uvs) {
      uvAccessor = accessors.length;
      accessors.push({
        bufferView: uvView,
        componentType: 5126,
        count: geometry.uvs.length / 2,
        type: 'VEC2',
      });
    }
    const materialsById = new Map(
      normalizeMaterials(document).map((material) => [material.id, material]),
    );
    const slotMaterialIndex = (slotIndex: number): number => {
      const slot = object.materialSlots?.[slotIndex];
      const material = slot?.materialId ? materialsById.get(slot.materialId) : undefined;
      const effective = material
        ? effectiveMaterial(material, {}, document.images ?? [], document.nodeGroups ?? [])
        : null;
      const gltfMaterial = material
        ? materialToGltf(effective as NonNullable<typeof effective>)
        : {
            name: `${object.name} Material`,
            pbrMetallicRoughness: {
              baseColorFactor: hexToLinearRgba(object.color),
              metallicFactor: 0,
              roughnessFactor: 0.8,
            },
          };
      if (material && effective) {
        const composite = compositePaintChannel(
          document,
          material,
          'baseColor',
          effective.principled.baseColor,
        );
        if (composite) {
          let textureIndex = textureByMaterial.get(material.id);
          if (textureIndex === undefined) {
            const png = encodePngRgba(composite.width, composite.height, composite.pixels);
            gltfImages.push({
              name: `${material.name} Base Color`,
              mimeType: 'image/png',
              uri: `data:image/png;base64,${png.toString('base64')}`,
            });
            gltfTextures.push({ source: gltfImages.length - 1, sampler: 0 });
            textureIndex = gltfTextures.length - 1;
            textureByMaterial.set(material.id, textureIndex);
          }
          const pbr = (gltfMaterial as { pbrMetallicRoughness: Record<string, unknown> })
            .pbrMetallicRoughness;
          pbr.baseColorTexture = { index: textureIndex, texCoord: 0 };
          pbr.baseColorFactor = [1, 1, 1, effective.principled.alpha];
        }
      }
      const existing = materials.findIndex(
        (entry) => JSON.stringify(entry) === JSON.stringify(gltfMaterial),
      );
      if (existing >= 0) return existing;
      materials.push(gltfMaterial);
      return materials.length - 1;
    };
    // One primitive per used material slot, sharing vertex accessors.
    const slotTriangles = new Map<number, number[]>();
    const triCount = geometry.indices.length / 3;
    for (let tri = 0; tri < triCount; tri++) {
      const slot = geometry.triSlots?.[tri] ?? 0;
      const list = slotTriangles.get(slot) ?? [];
      list.push(
        geometry.indices[tri * 3] as number,
        geometry.indices[tri * 3 + 1] as number,
        geometry.indices[tri * 3 + 2] as number,
      );
      slotTriangles.set(slot, list);
    }
    const primitives = [...slotTriangles.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([slot, slotIndices]) => {
        const idxView = addBuffer(Buffer.from(new Uint32Array(slotIndices).buffer), 34963);
        const idxAccessor = accessors.length;
        accessors.push({
          bufferView: idxView,
          componentType: 5125,
          count: slotIndices.length,
          type: 'SCALAR',
        });
        return {
          attributes: {
            [GLTF_POSITION]: posAccessor,
            [GLTF_NORMAL]: posAccessor + 1,
            ...(uvAccessor !== null ? { [GLTF_TEXCOORD_0]: uvAccessor } : {}),
          },
          indices: idxAccessor,
          material: slotMaterialIndex(slot),
        };
      });
    meshIndexByObject.set(object.id, meshes.length);
    meshes.push({ name: object.name, primitives });
  }
  // Point clouds export as glTF POINTS primitives (mode 0) with
  // per-point COLOR_0; radius/attributes ride node extras (glTF has
  // no point-size or custom attribute column standard).
  for (const object of document.objects) {
    if (object.kind !== 'pointCloud' || !object.pointCloud) continue;
    const cloud = normalizePointCloud(object.pointCloud);
    if (cloud.points.length === 0) continue;
    const positions = new Float32Array(cloud.points.flatMap((point) => point.co));
    const colors = new Float32Array(
      cloud.points.flatMap((point) => hexToLinearRgba(point.color).slice(0, 3)),
    );
    const posView = addBuffer(Buffer.from(positions.buffer), 34962);
    const colorView = addBuffer(Buffer.from(colors.buffer), 34962);
    const posAccessor = accessors.length;
    const min: Vec3 = [Infinity, Infinity, Infinity];
    const max: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (const point of cloud.points) {
      for (let axis = 0; axis < 3; axis++) {
        min[axis] = Math.min(min[axis] as number, point.co[axis] as number);
        max[axis] = Math.max(max[axis] as number, point.co[axis] as number);
      }
    }
    accessors.push({
      bufferView: posView,
      componentType: 5126,
      count: cloud.points.length,
      type: 'VEC3',
      min,
      max,
    });
    accessors.push({
      bufferView: colorView,
      componentType: 5126,
      count: cloud.points.length,
      type: 'VEC3',
    });
    materials.push({
      name: `${object.name} Material`,
      pbrMetallicRoughness: {
        baseColorFactor: hexToLinearRgba(object.color),
        metallicFactor: 0,
        roughnessFactor: 0.8,
      },
    });
    meshIndexByObject.set(object.id, meshes.length);
    meshes.push({
      name: object.name,
      primitives: [
        {
          attributes: { [GLTF_POSITION]: posAccessor, [GLTF_COLOR_0]: posAccessor + 1 },
          material: materials.length - 1,
          mode: 0,
        },
      ],
    });
  }
  // Grease Pencil data-blocks are document-level (not objects):
  // export each as a ribbon-mesh node (glTF has no stroke type).
  const meshIndexByGreasePencil = new Map<string, number>();
  for (const greasePencil of document.greasePencils ?? []) {
    const geometry = meshGeometry(greasePencilMesh(greasePencil, 1));
    if (geometry.positions.length === 0 || geometry.indices.length === 0) continue;
    const posView = addBuffer(Buffer.from(new Float32Array(geometry.positions).buffer), 34962);
    const normView = addBuffer(Buffer.from(new Float32Array(geometry.normals).buffer), 34962);
    const idxView = addBuffer(Buffer.from(new Uint32Array(geometry.indices).buffer), 34963);
    const posAccessor = accessors.length;
    const min: Vec3 = [Infinity, Infinity, Infinity];
    const max: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < geometry.positions.length; i += 3) {
      for (let axis = 0; axis < 3; axis++) {
        const value = geometry.positions[i + axis] as number;
        min[axis] = Math.min(min[axis] as number, value);
        max[axis] = Math.max(max[axis] as number, value);
      }
    }
    accessors.push({
      bufferView: posView,
      componentType: 5126,
      count: geometry.positions.length / 3,
      type: 'VEC3',
      min,
      max,
    });
    accessors.push({
      bufferView: normView,
      componentType: 5126,
      count: geometry.normals.length / 3,
      type: 'VEC3',
    });
    accessors.push({
      bufferView: idxView,
      componentType: 5125,
      count: geometry.indices.length,
      type: 'SCALAR',
    });
    materials.push({
      name: `${greasePencil.name} Material`,
      pbrMetallicRoughness: {
        baseColorFactor: [0, 0, 0, 1],
        metallicFactor: 0,
        roughnessFactor: 0.8,
      },
    });
    meshIndexByGreasePencil.set(greasePencil.id, meshes.length);
    meshes.push({
      name: greasePencil.name,
      primitives: [
        {
          attributes: { [GLTF_POSITION]: posAccessor, [GLTF_NORMAL]: posAccessor + 1 },
          indices: posAccessor + 2,
          material: materials.length - 1,
        },
      ],
    });
  }
  const cameras: unknown[] = [];
  const cameraIndexByObject = new Map<string, number>();
  for (const object of document.objects) {
    if (object.kind !== 'camera') continue;
    const camera = object.camera ?? defaultCamera();
    cameraIndexByObject.set(object.id, cameras.length);
    cameras.push(
      camera.type === 'orthographic'
        ? {
            name: object.name,
            type: 'orthographic',
            orthographic: {
              xmag: camera.orthoScale / 2,
              ymag: camera.orthoScale / 2 / (16 / 9),
              znear: camera.clipStart,
              zfar: camera.clipEnd,
            },
          }
        : {
            name: object.name,
            type: 'perspective',
            perspective: {
              aspectRatio: 16 / 9,
              yfov: cameraFieldOfView(camera).vertical,
              znear: camera.clipStart,
              zfar: camera.clipEnd,
            },
          },
    );
  }
  // KHR_lights_punctual: point/spot/directional map directly; area
  // lights have no glTF equivalent and export as plain nodes with
  // their data in extras (stated, not silently dropped).
  const lights: unknown[] = [];
  const lightIndexByObject = new Map<string, number>();
  for (const object of document.objects) {
    if (object.kind !== 'light') continue;
    const light = object.light ?? defaultLight();
    if (light.type === 'area') continue;
    const [r, g, b] = hexToLinearRgba(light.color);
    lightIndexByObject.set(object.id, lights.length);
    lights.push({
      name: object.name,
      type: light.type === 'sun' ? 'directional' : light.type,
      color: [r, g, b],
      intensity: light.energy,
      ...(light.useCustomDistance && light.cutoffDistance > 0
        ? { range: light.cutoffDistance }
        : {}),
      ...(light.type === 'spot'
        ? {
            spot: {
              innerConeAngle: (light.spotSize / 2) * (1 - light.spotBlend),
              outerConeAngle: light.spotSize / 2,
            },
          }
        : {}),
    });
  }
  const nodeIndexByObject = new Map(document.objects.map((o, i) => [o.id, i]));
  const nodes = document.objects.map((object) => {
    const transform = evaluateTransform(object, document.objects);
    return {
      name: object.name,
      translation: transform.position,
      rotation: eulerToQuaternion(transform.rotation),
      scale: transform.scale,
      ...(meshIndexByObject.has(object.id) ? { mesh: meshIndexByObject.get(object.id) } : {}),
      ...(cameraIndexByObject.has(object.id) ? { camera: cameraIndexByObject.get(object.id) } : {}),
      ...(lightIndexByObject.has(object.id)
        ? {
            extensions: {
              [GLTF_KHR_LIGHTS_PUNCTUAL]: { light: lightIndexByObject.get(object.id) },
            },
          }
        : {}),
      children: document.objects
        .filter((child) => child.parentId === object.id)
        .map((child) => nodeIndexByObject.get(child.id)),
      extras: {
        dockflowKind: object.kind,
        dockflowId: object.id,
        ...(object.kind === 'light' && object.light?.type === 'area'
          ? { dockflowAreaLight: object.light }
          : {}),
        ...(object.kind === 'speaker' && object.speaker ? { dockflowSpeaker: object.speaker } : {}),
        ...(object.kind === 'empty' && object.empty ? { dockflowEmpty: object.empty } : {}),
        ...(object.kind === 'volume' && object.volume
          ? {
              dockflowVolume: {
                resolution: object.volume.resolution,
                size: object.volume.size,
                stepRate: object.volume.stepRate,
                clipMin: object.volume.clipMin,
                clipMax: object.volume.clipMax,
                threshold: object.volume.threshold,
                shader: object.volume.shader,
                grids: object.volume.grids.map(({ name, type, background }) => ({
                  name,
                  type,
                  background,
                })),
              },
            }
          : {}),
        ...(object.kind === 'pointCloud' && object.pointCloud
          ? {
              dockflowPointCloud: {
                pointCount: object.pointCloud.points.length,
                radii: object.pointCloud.points.map((point) => point.radius),
                attributes: object.pointCloud.attributes,
              },
            }
          : {}),
      },
    };
  });
  const greasePencilNodes = (document.greasePencils ?? [])
    .filter((greasePencil) => meshIndexByGreasePencil.has(greasePencil.id))
    .map((greasePencil) => ({
      name: greasePencil.name,
      mesh: meshIndexByGreasePencil.get(greasePencil.id),
      extras: {
        dockflowKind: 'greasePencil',
        dockflowId: greasePencil.id,
        dockflowGreasePencil: 'ribbon-mesh-fallback',
      },
    }));
  const roots = [
    ...document.objects
      .filter((o) => !o.parentId || !nodeIndexByObject.has(o.parentId))
      .map((o) => nodeIndexByObject.get(o.id)),
    ...greasePencilNodes.map((_, i) => nodes.length + i),
  ];
  const buffer = Buffer.concat(bufferChunks);
  return JSON.stringify({
    asset: { version: '2.0', generator: 'Dockflow Blender editor' },
    scene: 0,
    scenes: [{ name, nodes: roots }],
    nodes: [...nodes, ...greasePencilNodes],
    meshes,
    cameras,
    ...(lights.length > 0
      ? {
          extensionsUsed: [GLTF_KHR_LIGHTS_PUNCTUAL],
          extensions: { [GLTF_KHR_LIGHTS_PUNCTUAL]: { lights } },
        }
      : {}),
    materials,
    ...(gltfImages.length
      ? {
          images: gltfImages,
          textures: gltfTextures,
          samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
        }
      : {}),
    accessors,
    bufferViews,
    buffers: [
      {
        byteLength: buffer.length,
        uri: `data:application/octet-stream;base64,${buffer.toString('base64')}`,
      },
    ],
  });
}
