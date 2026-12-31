import { evaluateShaderTree } from '../evaluate-shader-tree';
import { hexToLinear } from '../hex-to-linear';
import { linearToSrgb } from '../linear-to-srgb';
import { normalizeMaterials } from '../normalize-materials';
import { samplePaintChannel } from '../sample-paint-channel';
import type { BlenderSceneDocument, Vec2, Vec3 } from '../scene-types';
import { normalizeUvData, unwrapMesh } from '../uv-unwrap';
import { add } from './add';
import type { BakeResult, BakeTypeInfo, ShadePoint, WorldMesh } from './baking-types';
import { BAKE_TYPE_CATALOGUE } from './baking-types';
import { buildBvh } from './build-bvh';
import { clamp01 } from './clamp01';
import { cross } from './cross';
import { dot } from './dot';
import { environmentSampler } from './environment-sampler';
import { length } from './length';
import { materialForFace } from './material-for-face';
import { mix3 } from './mix3';
import { mul3 } from './mul3';
import { normalizeBakeSettings } from './normalize-bake-settings';
import { normalize3 } from './normalize3';
import { objectMesh } from './object-mesh';
import { occluded } from './occluded';
import { rotateEuler } from './rotate-euler';
import { scale3 } from './scale3';
import { sceneLights } from './scene-lights';
import { sceneTriangles } from './scene-triangles';
import { sub } from './sub';
import { worldMesh } from './world-mesh';

/** Bake one object into an RGBA byte grid (top row first). */
export function bakeObject(
  document: BlenderSceneDocument,
  objectId: string,
  rawSettings: unknown,
  options: { sourceObjectIds?: string[] | undefined } = {},
): BakeResult {
  const settings = normalizeBakeSettings(rawSettings);
  normalizeMaterials(document);
  const object = document.objects.find((o) => o.id === objectId);
  if (!object) throw new Error(`Object not found: ${objectId}`);
  const world = worldMesh(object);
  if (!world) throw new Error(`Object ${object.name} has no mesh geometry to bake`);
  const warnings: string[] = [];

  // UV map: named, else render map; missing/degenerate UVs get a
  // smart unwrap so primitives bake sensibly (stated in warnings).
  let mesh = world.mesh;
  const hadUv = Boolean(mesh.uv?.maps?.length);
  let uvData = normalizeUvData(mesh);
  const allZero = uvData.maps.every((m) => m.uvs.flat().every((uv) => uv[0] === 0 && uv[1] === 0));
  if (!hadUv || allZero) {
    mesh = unwrapMesh(mesh, 'smart');
    uvData = normalizeUvData(mesh);
    warnings.push('Object had no usable UV map; baked with a smart UV project.');
  }
  const map =
    uvData.maps.find((m) => m.name === settings.uvMap) ??
    (uvData.maps[uvData.renderIndex] as (typeof uvData.maps)[number]);
  if (settings.uvMap && map.name !== settings.uvMap)
    warnings.push(`UV map "${settings.uvMap}" not found; used "${map.name}".`);

  // Cage: rasterise cage UVs, interpolate active positions by index.
  let rasterUvs = map.uvs;
  if (settings.cageObjectId) {
    const cage = document.objects.find((o) => o.id === settings.cageObjectId);
    const cageMesh = cage ? objectMesh(cage) : null;
    if (cageMesh && cageMesh.faces.length === mesh.faces.length) {
      const cageData = normalizeUvData(cageMesh);
      rasterUvs = (cageData.maps[cageData.renderIndex] as (typeof cageData.maps)[number]).uvs;
    } else {
      warnings.push('Cage object missing or topology differs; cage ignored.');
    }
  }

  const triangles = sceneTriangles(document);
  const bvh = buildBvh(triangles);
  const lights = sceneLights(document);
  const environmentColor = environmentSampler(document);
  const boundsMin: Vec3 = [Infinity, Infinity, Infinity];
  const boundsMax: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const p of world.positions)
    for (let axis = 0; axis < 3; axis++) {
      boundsMin[axis] = Math.min(boundsMin[axis] as number, p[axis] as number);
      boundsMax[axis] = Math.max(boundsMax[axis] as number, p[axis] as number);
    }
  const diagonal = Math.max(0.001, length(sub(boundsMax, boundsMin)));
  const rayDistance = settings.rayDistance > 0 ? settings.rayDistance : diagonal * 4;

  // Per-vertex AO: deterministic hemisphere rays against the BVH.
  const aoDirs: Vec3[] = [];
  for (let i = 0; i < 16; i++) {
    const phi = i * 2.399963; // golden angle
    const y = (i + 0.5) / 16;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    aoDirs.push([r * Math.cos(phi), y, r * Math.sin(phi)]);
  }
  const vertexAo = world.positions.map((position, index) => {
    const normal = world.normals[index] as Vec3;
    const tangent = normalize3(
      Math.abs(normal[1]) < 0.9 ? cross([0, 1, 0], normal) : cross([1, 0, 0], normal),
    );
    const bitangent = cross(normal, tangent);
    let open = 0;
    for (const dir of aoDirs) {
      const worldDir = normalize3(
        add(add(scale3(tangent, dir[0]), scale3(normal, dir[1])), scale3(bitangent, dir[2])),
      );
      const origin = add(position, scale3(normal, 0.001 + settings.extrusion * 0.1));
      if (!occluded(bvh, origin, worldDir, rayDistance)) open += dir[1];
    }
    const total = aoDirs.reduce((sum, d) => sum + d[1], 0);
    return clamp01(open / total);
  });

  // Selected-to-active sources: nearest source triangle wins.
  interface SourceFace {
    world: WorldMesh;
    faceIndex: number;
    centroid: Vec3;
    uv: Vec2;
  }
  const sourceFaces: SourceFace[] = [];
  if (settings.selectedToActive) {
    for (const sourceId of options.sourceObjectIds ?? []) {
      const source = document.objects.find((o) => o.id === sourceId);
      const sourceWorld = source ? worldMesh(source) : null;
      if (!source || !sourceWorld) continue;
      sourceWorld.mesh.faces.forEach((face, faceIndex) => {
        const centroid = scale3(
          face.reduce<Vec3>((acc, idx) => add(acc, sourceWorld.positions[idx] as Vec3), [0, 0, 0]),
          1 / face.length,
        );
        const sourceUvData = normalizeUvData(sourceWorld.mesh);
        const sourceMap = sourceUvData.maps[
          sourceUvData.renderIndex
        ] as (typeof sourceUvData.maps)[number];
        const faceUv = sourceMap.uvs[faceIndex] ?? [];
        sourceFaces.push({
          world: sourceWorld,
          faceIndex,
          centroid,
          uv: faceUv.length
            ? [
                faceUv.reduce((sum, p) => sum + p[0], 0) / faceUv.length,
                faceUv.reduce((sum, p) => sum + p[1], 0) / faceUv.length,
              ]
            : [0.5, 0.5],
        });
      });
    }
    if (!sourceFaces.length)
      warnings.push('Selected-to-active with no source objects; baked the active object itself.');
  }
  let sourceMisses = 0;

  const { width, height } = settings;
  const pixels = new Uint8Array(width * height * 4);
  const written = new Uint8Array(width * height);
  const tileU = (settings.udimTile - 1001) % 10;
  const tileV = Math.floor((settings.udimTile - 1001) / 10);
  let skippedOutsideTile = 0;

  const staticEvaluations = new Map<string, ReturnType<typeof evaluateShaderTree>>();
  const shade = (point: ShadePoint): Vec3 => {
    const cached =
      !point.material.useNodes || !point.material.nodeTree
        ? staticEvaluations.get(point.material.id)
        : undefined;
    const evaluation =
      cached ??
      evaluateShaderTree(
        point.material,
        {
          uv: point.uv,
          position: point.position,
          normal: point.normal,
          view: point.normal,
          vertexColor: point.vertexColor,
          objectColor: hexToLinear(object.color),
        },
        document.images ?? [],
        document.nodeGroups ?? [],
      );
    if (!point.material.useNodes || !point.material.nodeTree)
      staticEvaluations.set(point.material.id, evaluation);
    const p = evaluation.principled;
    const baseColor = samplePaintChannel(
      document,
      point.material,
      'baseColor',
      point.uv,
      p.baseColor,
    );
    const type = settings.type;

    // Direct light + shadow visibility per light.
    let direct: Vec3 = [0, 0, 0];
    let glossy: Vec3 = [0, 0, 0];
    let visibility = 0;
    let visibilityWeight = 0;
    for (const light of lights) {
      const toLight = light.position
        ? normalize3(sub(light.position, point.position))
        : scale3(light.direction, -1);
      const ndl = Math.max(0, dot(point.normal, toLight));
      const dist = light.position ? length(sub(light.position, point.position)) : rayDistance;
      const lit =
        !light.shadow ||
        !occluded(
          bvh,
          add(point.position, scale3(point.normal, 0.001 + settings.extrusion * 0.1)),
          toLight,
          Math.min(dist, rayDistance),
        );
      const sampled = light.sample(dist);
      const weight = sampled.intensity * ndl;
      visibility += (lit ? 1 : 0) * weight;
      visibilityWeight += weight;
      if (!lit) continue;
      direct = add(direct, scale3(sampled.color, weight));
      // GGX-ish specular lobe toward the normal (view = normal).
      const half = normalize3(add(toLight, point.normal));
      const ndh = Math.max(0, dot(point.normal, half));
      const alpha = Math.max(0.02, p.roughness * p.roughness);
      const spec = (alpha * alpha) / Math.max(1e-6, (ndh * ndh * (alpha * alpha - 1) + 1) ** 2);
      const f0 = mix3([0.04, 0.04, 0.04], baseColor, p.metallic);
      glossy = add(glossy, mul3(f0, scale3(sampled.color, weight * Math.min(2, spec * 0.25))));
    }
    const shadowFactor = visibilityWeight > 0 ? visibility / visibilityWeight : 1;
    const indirect = scale3(environmentColor(point.normal), 0.35 * point.ao);
    const diffuseLight = add(
      settings.passes.direct ? direct : [0, 0, 0],
      settings.passes.indirect ? indirect : [0, 0, 0],
    );
    const diffuseColor = settings.passes.color ? baseColor : ([1, 1, 1] as Vec3);
    const diffuse = mul3(diffuseColor, diffuseLight);
    const emission = scale3(p.emissionColor, p.emissionStrength);

    switch (type) {
      case 'diffuse':
        return diffuse;
      case 'glossy':
        return settings.passes.direct ? glossy : [0, 0, 0];
      case 'transmission':
        return scale3(mul3(baseColor, add(direct, indirect)), p.transmissionWeight);
      case 'emission':
        return emission;
      case 'environment':
        return environmentColor(point.normal);
      case 'shadow':
        return [shadowFactor, shadowFactor, shadowFactor];
      case 'ao':
        return [point.ao, point.ao, point.ao];
      case 'normal': {
        const bitangent = normalize3(cross(point.normal, point.tangent));
        const ts: Vec3 = [
          dot(point.tangent, point.normal),
          dot(bitangent, point.normal),
          dot(point.normal, point.normal),
        ];
        // Tangent-space normal of the smooth surface is flat by
        // construction; perturb by the material normal input.
        const n = normalize3([
          ts[0] + (p.normal[0] - 0.5) * 2,
          ts[1] + (p.normal[1] - 0.5) * 2,
          Math.max(0.05, p.normal[2]),
        ]);
        return [n[0] * 0.5 + 0.5, n[1] * 0.5 + 0.5, n[2] * 0.5 + 0.5];
      }
      case 'roughness':
        return [p.roughness, p.roughness, p.roughness];
      case 'metallic':
        return [p.metallic, p.metallic, p.metallic];
      case 'uv':
        return [clamp01(point.uv[0]), clamp01(point.uv[1]), 0];
      case 'position':
        return [0, 1, 2].map((axis) => {
          const size = (boundsMax[axis] as number) - (boundsMin[axis] as number);
          return size > 1e-9
            ? clamp01(((point.position[axis] as number) - (boundsMin[axis] as number)) / size)
            : 0.5;
        }) as Vec3;
      case 'vectorDisplacement': {
        const d = evaluation.displacement * point.material.displacementScale;
        const v = scale3(point.normal, d);
        return [v[0] * 0.5 + 0.5, v[1] * 0.5 + 0.5, v[2] * 0.5 + 0.5];
      }
      default: // combined
        return add(
          add(diffuse, glossy),
          add(emission, scale3(mul3(baseColor, indirect), p.transmissionWeight)),
        );
    }
  };

  // Multires normal/displacement: high level delta per base vertex.
  const multires = mesh.sculpt?.multires;
  const highLevel = multires?.levels?.[multires.levels.length - 1];
  const useMultires =
    highLevel &&
    (settings.type === 'normal' || settings.type === 'vectorDisplacement') &&
    highLevel.vertices.length === mesh.vertices.length;

  mesh.faces.forEach((face, faceIndex) => {
    const faceUvs = rasterUvs[faceIndex] ?? [];
    const material = materialForFace(document, object, mesh, faceIndex);
    for (let i = 1; i + 1 < face.length; i++) {
      const corners = [0, i, i + 1];
      const uvs = corners.map((corner) => {
        const uv = faceUvs[corner] ?? [0, 0];
        return [uv[0] - tileU, uv[1] - tileV] as Vec2;
      });
      const minX = Math.max(0, Math.floor(Math.min(...uvs.map((u) => u[0])) * width));
      const maxX = Math.min(width - 1, Math.ceil(Math.max(...uvs.map((u) => u[0])) * width));
      const minY = Math.max(0, Math.floor((1 - Math.max(...uvs.map((u) => u[1]))) * height));
      const maxY = Math.min(
        height - 1,
        Math.ceil((1 - Math.min(...uvs.map((u) => u[1]))) * height),
      );
      if (maxX < minX || maxY < minY) {
        skippedOutsideTile += 1;
        continue;
      }
      const [a, b, c] = uvs as [Vec2, Vec2, Vec2];
      const denom = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
      if (Math.abs(denom) < 1e-12) continue;
      const vertexIndices = corners.map((corner) => face[corner] as number);
      // Tangent from UV gradient of the triangle.
      const e1 = sub(
        world.positions[vertexIndices[1] as number] as Vec3,
        world.positions[vertexIndices[0] as number] as Vec3,
      );
      const e2 = sub(
        world.positions[vertexIndices[2] as number] as Vec3,
        world.positions[vertexIndices[0] as number] as Vec3,
      );
      const du1 = b[0] - a[0];
      const dv1 = b[1] - a[1];
      const du2 = c[0] - a[0];
      const dv2 = c[1] - a[1];
      const det = du1 * dv2 - du2 * dv1;
      const tangent =
        Math.abs(det) > 1e-12
          ? normalize3(scale3(sub(scale3(e1, dv2), scale3(e2, dv1)), 1 / det))
          : normalize3(e1);

      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const u = (x + 0.5) / width;
          const v = 1 - (y + 0.5) / height;
          const w0 = ((b[1] - c[1]) * (u - c[0]) + (c[0] - b[0]) * (v - c[1])) / denom;
          const w1 = ((c[1] - a[1]) * (u - c[0]) + (a[0] - c[0]) * (v - c[1])) / denom;
          const w2 = 1 - w0 - w1;
          if (w0 < -1e-9 || w1 < -1e-9 || w2 < -1e-9) continue;
          const weights = [w0, w1, w2];
          const interp3 = (values: Vec3[]): Vec3 =>
            [0, 1, 2].map((axis) =>
              weights.reduce((sum, w, k) => sum + w * ((values[k] as Vec3)[axis] as number), 0),
            ) as Vec3;
          let position = interp3(vertexIndices.map((idx) => world.positions[idx] as Vec3));
          let normal = normalize3(interp3(vertexIndices.map((idx) => world.normals[idx] as Vec3)));
          const vertexColor = interp3(
            vertexIndices.map((idx) => mesh.sculpt?.colors?.[idx] ?? ([1, 1, 1] as Vec3)),
          );
          const ao = weights.reduce(
            (sum, w, k) => sum + w * (vertexAo[vertexIndices[k] as number] ?? 1),
            0,
          );
          let shadeMaterial = material;
          let shadeUv: Vec2 = [u + tileU, v + tileV];

          if (useMultires && highLevel) {
            const high = interp3(
              vertexIndices.map((idx) => {
                const local = highLevel.vertices[idx] as Vec3;
                return add(
                  object.transform.position,
                  rotateEuler(
                    [
                      local[0] * object.transform.scale[0],
                      local[1] * object.transform.scale[1],
                      local[2] * object.transform.scale[2],
                    ],
                    object.transform.rotation,
                  ),
                );
              }),
            );
            if (settings.type === 'vectorDisplacement') {
              const delta = sub(high, position);
              const o = (y * width + x) * 4;
              pixels[o] = Math.round(clamp01(delta[0] * 0.5 + 0.5) * 255);
              pixels[o + 1] = Math.round(clamp01(delta[1] * 0.5 + 0.5) * 255);
              pixels[o + 2] = Math.round(clamp01(delta[2] * 0.5 + 0.5) * 255);
              pixels[o + 3] = 255;
              written[y * width + x] = 1;
              continue;
            }
            // Normal from high-level offset direction.
            const delta = sub(high, position);
            if (length(delta) > 1e-9) normal = normalize3(add(normal, scale3(delta, 2)));
          }

          if (sourceFaces.length) {
            let best: SourceFace | null = null;
            let bestDist = Infinity;
            for (const source of sourceFaces) {
              const dist = length(sub(source.centroid, position));
              if (dist < bestDist) {
                bestDist = dist;
                best = source;
              }
            }
            const maxReach = rayDistance + settings.extrusion;
            if (!best || bestDist > maxReach) {
              sourceMisses += 1;
              continue;
            }
            const sourceFace = best.world.mesh.faces[best.faceIndex] as number[];
            shadeMaterial = materialForFace(
              document,
              best.world.object,
              best.world.mesh,
              best.faceIndex,
            );
            position = best.centroid;
            normal = normalize3(
              scale3(
                sourceFace.reduce<Vec3>(
                  (acc, idx) => add(acc, best.world.normals[idx] as Vec3),
                  [0, 0, 0],
                ),
                1 / sourceFace.length,
              ),
            );
            shadeUv = best.uv;
          }

          const color = shade({
            uv: shadeUv,
            position,
            normal,
            tangent,
            vertexColor,
            material: shadeMaterial,
            ao,
          });
          const info = BAKE_TYPE_CATALOGUE.find((entry) => entry.type === settings.type);
          const encode = (value: number) =>
            Math.round(clamp01(info?.colorSpace === 'sRGB' ? linearToSrgb(value) : value) * 255);
          const o = (y * width + x) * 4;
          pixels[o] = encode(color[0]);
          pixels[o + 1] = encode(color[1]);
          pixels[o + 2] = encode(color[2]);
          pixels[o + 3] = 255;
          written[y * width + x] = 1;
        }
      }
    }
  });

  if (skippedOutsideTile > 0)
    warnings.push(`${skippedOutsideTile} triangle(s) fell outside UDIM tile ${settings.udimTile}.`);
  if (sourceMisses > 0)
    warnings.push(`${sourceMisses} texel(s) found no source surface within ray distance.`);

  // Margin dilation: BFS from written texels.
  if (settings.margin > 0) {
    let frontier: Array<[number, number]> = [];
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) if (written[y * width + x]) frontier.push([x, y]);
    const claimed = new Uint8Array(written);
    for (let step = 0; step < settings.margin && frontier.length; step++) {
      const next: Array<[number, number]> = [];
      for (const [x, y] of frontier) {
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          if (claimed[ny * width + nx]) continue;
          claimed[ny * width + nx] = 1;
          const from = (y * width + x) * 4;
          const to = (ny * width + nx) * 4;
          pixels[to] = pixels[from] as number;
          pixels[to + 1] = pixels[from + 1] as number;
          pixels[to + 2] = pixels[from + 2] as number;
          pixels[to + 3] = 255;
          next.push([nx, ny]);
        }
      }
      frontier = next;
    }
  }

  const texelsWritten = written.reduce((sum, v) => sum + v, 0);
  const info = BAKE_TYPE_CATALOGUE.find((entry) => entry.type === settings.type) as BakeTypeInfo;
  return {
    type: settings.type,
    width,
    height,
    pixels,
    coverage: texelsWritten / (width * height),
    texelsWritten,
    faces: mesh.faces.length,
    uvMap: map.name,
    colorSpace: info.colorSpace,
    warnings,
  };
}
