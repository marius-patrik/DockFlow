import { objectGeometry } from './object-geometry';
import type { BlenderSceneDocument } from './scene-types';

export function sceneStatistics(document: BlenderSceneDocument) {
  const objects = document.objects ?? [];
  let vertices = 0;
  let faces = 0;
  let triangles = 0;
  let geometryBytes = 0;
  let visible = 0;
  const groups = new Map<string, { signature: string; instances: number; trianglesEach: number }>();
  for (const object of objects) {
    const geo = objectGeometry(object);
    vertices += geo.vertices;
    faces += geo.faces;
    triangles += geo.triangles;
    geometryBytes += geo.bytes;
    if (object.visible) visible += 1;
    if (geo.triangles > 0 || object.assetId) {
      const group = groups.get(geo.signature) ?? {
        signature: geo.signature,
        instances: 0,
        trianglesEach: geo.triangles,
      };
      group.instances += 1;
      groups.set(geo.signature, group);
    }
  }
  const instanceGroups = [...groups.values()].sort((a, b) => b.instances - a.instances);
  const drawable = instanceGroups.reduce((sum, g) => sum + g.instances, 0);
  const textureBytes = (document.images ?? []).reduce(
    (sum, image) => sum + Math.round(image.width * image.height * 4 * (4 / 3)),
    0,
  );
  return {
    objects: objects.length,
    visibleObjects: visible,
    vertices,
    faces,
    triangles,
    geometryBytes,
    textureBytes,
    instanceGroups,
    naiveDrawCalls: drawable,
    instancedDrawCalls: instanceGroups.length,
    savedDrawCalls: drawable - instanceGroups.length,
    maxInstancesInGroup: instanceGroups[0]?.instances ?? 0,
  };
}
