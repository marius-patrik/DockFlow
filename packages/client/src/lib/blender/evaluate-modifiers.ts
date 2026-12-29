import { type LatticeDeformContext, latticeDeformMesh } from './evaluate-lattice';
import { evaluateGeometryGroup } from './geometry-nodes';
import { applyMeshOperator, faceNormal } from './mesh-operators';
import type { BlenderMesh, BlenderModifier, Vec3 } from './scene-types';

/** Modifier stack evaluation (slice 3, parity §3). Pure + deterministic:
 * server is authoritative (blender.evaluatedObject / applyModifier),
 * client runs the same code as viewport echo. Stack order matters. */

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const clone = (m: BlenderMesh): BlenderMesh => ({
  vertices: m.vertices.map((v) => [...v] as Vec3),
  faces: m.faces.map((f) => [...f]),
  ...(m.shadeSmooth !== undefined ? { shadeSmooth: m.shadeSmooth } : {}),
});

function arrayModifier(mesh: BlenderMesh, count: number, offset: Vec3): BlenderMesh {
  const n = Math.max(1, Math.min(1000, Math.floor(count)));
  if (n === 1) return clone(mesh);
  const out = clone(mesh);
  for (let i = 1; i < n; i++) {
    const base = out.vertices.length;
    const shift = scale(offset, i);
    for (const v of mesh.vertices) out.vertices.push(add(v, shift));
    for (const f of mesh.faces) out.faces.push(f.map((v) => v + base));
  }
  return out;
}

function mirrorModifier(
  mesh: BlenderMesh,
  axes: [boolean, boolean, boolean],
  mergeDistance: number,
): BlenderMesh {
  let out = clone(mesh);
  axes.forEach((on, axis) => {
    if (on)
      out = applyMeshOperator(out, {
        type: 'mirror',
        axis: axis as 0 | 1 | 2,
        mergeThreshold: mergeDistance,
      });
  });
  return out;
}

/** Catmull-Clark subdivision (closed meshes; boundary edges use the
 * boundary rule: edge point = midpoint, vertex = 3/4 v + 1/8 neighbours). */
function catmullClark(mesh: BlenderMesh): BlenderMesh {
  const facePoints = mesh.faces.map((face) => {
    const c: Vec3 = [0, 0, 0];
    for (const v of face) {
      const p = mesh.vertices[v] as Vec3;
      c[0] += p[0];
      c[1] += p[1];
      c[2] += p[2];
    }
    return scale(c, 1 / face.length);
  });
  const edgeFaces = new Map<string, number[]>();
  const edgeEnds = new Map<string, [number, number]>();
  mesh.faces.forEach((face, fi) => {
    face.forEach((a, i) => {
      const b = face[(i + 1) % face.length] as number;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      edgeEnds.set(key, a < b ? [a, b] : [b, a]);
      edgeFaces.set(key, [...(edgeFaces.get(key) ?? []), fi]);
    });
  });
  const vertices: Vec3[] = [];
  const edgePointIndex = new Map<string, number>();
  for (const [key, [a, b]] of edgeEnds) {
    const faces = edgeFaces.get(key) as number[];
    const pa = mesh.vertices[a] as Vec3;
    const pb = mesh.vertices[b] as Vec3;
    let point: Vec3;
    if (faces.length === 2) {
      const f0 = facePoints[faces[0] as number] as Vec3;
      const f1 = facePoints[faces[1] as number] as Vec3;
      point = scale(add(add(pa, pb), add(f0, f1)), 0.25);
    } else {
      point = scale(add(pa, pb), 0.5);
    }
    edgePointIndex.set(key, vertices.length);
    vertices.push(point);
  }
  const facePointIndex = facePoints.map((p) => {
    vertices.push(p);
    return vertices.length - 1;
  });
  // Vertex points.
  const vertexFaces: number[][] = mesh.vertices.map(() => []);
  const vertexEdges: string[][] = mesh.vertices.map(() => []);
  mesh.faces.forEach((face, fi) => {
    for (const v of face) vertexFaces[v]?.push(fi);
  });
  for (const [key, [a, b]] of edgeEnds) {
    vertexEdges[a]?.push(key);
    vertexEdges[b]?.push(key);
  }
  const vertexPointIndex = mesh.vertices.map((p, v) => {
    const faces = vertexFaces[v] as number[];
    const edges = vertexEdges[v] as string[];
    const boundaryEdges = edges.filter((k) => (edgeFaces.get(k) as number[]).length !== 2);
    let point: Vec3;
    if (boundaryEdges.length === 2) {
      const others = boundaryEdges.map((k) => {
        const [a, b] = edgeEnds.get(k) as [number, number];
        return mesh.vertices[a === v ? b : a] as Vec3;
      });
      point = scale(add(scale(p, 6), add(others[0] as Vec3, others[1] as Vec3)), 1 / 8);
    } else if (faces.length === 0 || edges.length === 0) {
      point = [...p] as Vec3;
    } else {
      const n = edges.length;
      const q = scale(
        faces.reduce<Vec3>((acc, fi) => add(acc, facePoints[fi] as Vec3), [0, 0, 0]),
        1 / faces.length,
      );
      const r = scale(
        edges.reduce<Vec3>(
          (acc, k) => {
            const [a, b] = edgeEnds.get(k) as [number, number];
            return add(acc, scale(add(mesh.vertices[a] as Vec3, mesh.vertices[b] as Vec3), 0.5));
          },
          [0, 0, 0],
        ),
        1 / n,
      );
      point = scale(add(add(q, scale(r, 2)), scale(p, n - 3)), 1 / n);
    }
    vertices.push(point);
    return vertices.length - 1;
  });
  const faces: number[][] = [];
  mesh.faces.forEach((face, fi) => {
    face.forEach((v, i) => {
      const next = face[(i + 1) % face.length] as number;
      const prev = face[(i - 1 + face.length) % face.length] as number;
      const eNext = edgePointIndex.get(v < next ? `${v}-${next}` : `${next}-${v}`) as number;
      const ePrev = edgePointIndex.get(v < prev ? `${v}-${prev}` : `${prev}-${v}`) as number;
      faces.push([vertexPointIndex[v] as number, eNext, facePointIndex[fi] as number, ePrev]);
    });
  });
  return { vertices, faces, shadeSmooth: true };
}

function solidifyModifier(mesh: BlenderMesh, thickness: number, offset: number): BlenderMesh {
  // Vertex normals (area-weighted via face normals).
  const normals: Vec3[] = mesh.vertices.map(() => [0, 0, 0]);
  for (const face of mesh.faces) {
    const n = faceNormal(mesh, face);
    for (const v of face) normals[v] = add(normals[v] as Vec3, n);
  }
  const unit = normals.map((n) => {
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    return scale(n, 1 / len);
  });
  const outerShift = thickness * (1 + offset) * 0.5;
  const innerShift = -thickness * (1 - offset) * 0.5;
  const outer = mesh.vertices.map((v, i) => add(v, scale(unit[i] as Vec3, outerShift)));
  const inner = mesh.vertices.map((v, i) => add(v, scale(unit[i] as Vec3, innerShift)));
  const vertices = [...outer, ...inner];
  const base = mesh.vertices.length;
  const faces: number[][] = mesh.faces.map((f) => [...f]);
  for (const f of mesh.faces) faces.push([...f].reverse().map((v) => v + base));
  // Rim on boundary edges only (closed mesh: no rim, two shells).
  const edgeCount = new Map<string, number>();
  for (const face of mesh.faces) {
    face.forEach((a, i) => {
      const b = face[(i + 1) % face.length] as number;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      edgeCount.set(key, (edgeCount.get(key) ?? 0) + 1);
    });
  }
  for (const face of mesh.faces) {
    face.forEach((a, i) => {
      const b = face[(i + 1) % face.length] as number;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (edgeCount.get(key) === 1) faces.push([a, a + base, b + base, b]);
    });
  }
  return {
    vertices,
    faces,
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
  };
}

function simpleDeform(
  mesh: BlenderMesh,
  mode: 'twist' | 'bend' | 'taper' | 'stretch',
  axis: 0 | 1 | 2,
  angle: number,
  factor: number,
): BlenderMesh {
  const others = ([0, 1, 2] as const).filter((a) => a !== axis);
  const coords = mesh.vertices.map((v) => v[axis]);
  const min = Math.min(...coords);
  const max = Math.max(...coords);
  const span = max - min || 1;
  const vertices = mesh.vertices.map((v) => {
    const t = (v[axis] - min) / span;
    const out = [...v] as Vec3;
    if (mode === 'twist' || mode === 'bend') {
      const theta = angle * t;
      const [a, b] = others as [number, number];
      const x = v[a] as number;
      const y = v[b] as number;
      out[a] = x * Math.cos(theta) - y * Math.sin(theta);
      out[b] = x * Math.sin(theta) + y * Math.cos(theta);
      if (mode === 'bend') out[axis] = v[axis] + Math.sin(theta) * factor;
    } else if (mode === 'taper') {
      const s = 1 + factor * (t - 0.5);
      for (const a of others) out[a] = (v[a] as number) * s;
    } else {
      out[axis] = min + (v[axis] - min) * (1 + factor);
    }
    return out;
  });
  return {
    vertices,
    faces: mesh.faces.map((f) => [...f]),
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
  };
}

export function evaluateModifier(
  mesh: BlenderMesh,
  modifier: BlenderModifier,
  context?: LatticeDeformContext,
): BlenderMesh {
  if (!modifier.showViewport) return clone(mesh);
  switch (modifier.type) {
    case 'array':
      return arrayModifier(mesh, modifier.count, modifier.offset);
    case 'mirror':
      return mirrorModifier(mesh, modifier.axes, modifier.mergeDistance);
    case 'subdivision': {
      let out = clone(mesh);
      const levels = Math.max(0, Math.min(4, Math.floor(modifier.levels)));
      for (let i = 0; i < levels; i++) {
        if (out.faces.length > 200000) break;
        out =
          modifier.subdivisionType === 'simple'
            ? applyMeshOperator(out, { type: 'subdivide' })
            : catmullClark(out);
      }
      return out;
    }
    case 'solidify':
      return solidifyModifier(mesh, modifier.thickness, modifier.offset);
    case 'simpleDeform':
      return simpleDeform(mesh, modifier.mode, modifier.axis, modifier.angle, modifier.factor);
    case 'lattice': {
      // Needs scene context (the lattice object + both transforms);
      // without it the modifier is a no-op rather than a guess.
      const latticeObject = context?.objects.find(
        (candidate) => candidate.id === modifier.latticeId && candidate.kind === 'lattice',
      );
      if (!context || !latticeObject) return clone(mesh);
      return latticeDeformMesh(mesh, latticeObject, context, modifier.strength);
    }
    case 'triangulate':
      return applyMeshOperator(mesh, { type: 'triangulate' });
    case 'smooth':
      return applyMeshOperator(mesh, {
        type: 'smoothVertices',
        factor: Math.max(0, Math.min(1, modifier.factor)),
        repeat: Math.max(1, Math.min(100, Math.floor(modifier.iterations))),
      });
    case 'geometryNodes': {
      const document = context?.document;
      const group = document?.geometryNodeGroups?.find((g) => g.id === modifier.groupId);
      if (!document || !group) return clone(mesh);
      return evaluateGeometryGroup(document, group, mesh, {
        object: context?.object ?? null,
        inputs: modifier.inputs,
      }).mesh;
    }
  }
}

export function evaluateModifiers(
  mesh: BlenderMesh,
  modifiers: BlenderModifier[] = [],
  context?: LatticeDeformContext,
): BlenderMesh {
  return modifiers.reduce(
    (current, modifier) => evaluateModifier(current, modifier, context),
    clone(mesh),
  );
}

export const defaultModifier = (type: BlenderModifier['type'], id: string): BlenderModifier => {
  const base = {
    id,
    name: type.replace(/^./, (c) => c.toUpperCase()),
    showViewport: true,
    showRender: true,
  };
  switch (type) {
    case 'array':
      return { ...base, type, count: 3, offset: [1.2, 0, 0] };
    case 'mirror':
      return { ...base, type, axes: [true, false, false], mergeDistance: 0.001 };
    case 'subdivision':
      return { ...base, type, levels: 1, subdivisionType: 'catmullClark' };
    case 'solidify':
      return { ...base, type, thickness: 0.05, offset: 0 };
    case 'simpleDeform':
      return { ...base, type, mode: 'twist', axis: 2, angle: Math.PI / 2, factor: 0.5 };
    case 'lattice':
      return { ...base, type, latticeId: null, strength: 1 };
    case 'triangulate':
      return { ...base, type };
    case 'smooth':
      return { ...base, type, factor: 0.5, iterations: 1 };
    case 'geometryNodes':
      return { ...base, name: 'Geometry Nodes', type, groupId: null, inputs: {} };
  }
};
