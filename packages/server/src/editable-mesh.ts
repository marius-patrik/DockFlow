import type { BlenderMesh, BlenderObject } from '@dockflow/client/lib/blender/scene-types';
import { primitiveMesh } from '@dockflow/plugin-3d/functions/primitive-mesh';
import { TRPCError } from '@trpc/server';

export function editableMesh(object: BlenderObject): BlenderMesh {
  if (object.mesh) return object.mesh;
  if (object.kind === 'primitive' && object.primitive) {
    object.mesh = primitiveMesh(object.primitive);
    return object.mesh;
  }
  throw new TRPCError({
    code: 'BAD_REQUEST',
    message: 'Object has no editable mesh (convert it first)',
  });
}
