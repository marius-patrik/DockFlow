import { type CadImportedMesh, MAX_MESH_TRIANGLES } from './import-types';

export function capMesh(mesh: CadImportedMesh): CadImportedMesh {
  const triangles = Math.floor(mesh.indices.length / 3);
  if (triangles <= MAX_MESH_TRIANGLES) return mesh;
  mesh.indices = mesh.indices.slice(0, MAX_MESH_TRIANGLES * 3);
  mesh.warnings.push(
    `Mesh truncated to ${MAX_MESH_TRIANGLES} triangles (file has ${triangles}); simplify before import for the rest.`,
  );
  return mesh;
}
