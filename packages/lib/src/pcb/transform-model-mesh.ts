import type { MeshTransform, ModelMesh, Vec3 } from '@dockflow/lib/pcb/model-mesh';

const rotateAxis = (v: Vec3, axis: 0 | 1 | 2, degrees: number): Vec3 => {
  if (!degrees) return v;
  const a = (degrees * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const [x, y, z] = v;
  if (axis === 0) return [x, y * cos - z * sin, y * sin + z * cos];
  if (axis === 1) return [x * cos + z * sin, y, -x * sin + z * cos];
  return [x * cos - y * sin, x * sin + y * cos, z];
};

/** Apply offset/rotation/scale to every vertex (faces and colour kept). */
export function transformModelMesh(mesh: ModelMesh, transform: MeshTransform): ModelMesh {
  const scale = transform.scale ?? [1, 1, 1];
  const rotation = transform.rotation ?? [0, 0, 0];
  const offset = transform.offset ?? [0, 0, 0];
  return {
    ...mesh,
    vertices: mesh.vertices.map((v) => {
      const scaled: Vec3 = [v[0] * scale[0], v[1] * scale[1], v[2] * scale[2]];
      const rotated = rotateAxis(
        rotateAxis(rotateAxis(scaled, 2, rotation[2]), 1, rotation[1]),
        0,
        rotation[0],
      );
      return [rotated[0] + offset[0], rotated[1] + offset[1], rotated[2] + offset[2]];
    }),
  };
}
