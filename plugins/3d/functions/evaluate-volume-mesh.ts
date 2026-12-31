import { clippedDensity } from './clipped-density';
import { FACE_CORNERS } from './evaluate-volume';
import { normalizeVolume } from './normalize-volume';
import type { BlenderMesh, BlenderVolume, Vec3 } from './scene-types';
import { voxelCenter } from './voxel-center';
import { voxelSize } from './voxel-size';

/** Volume-to-mesh: exposed faces of voxels at/above the threshold
 * (after clipping), vertices welded by position. Null when nothing
 * is active. A uniform fog volume thresholds to its exact domain box. */
export function evaluateVolumeMesh(input: BlenderVolume): BlenderMesh | null {
  const volume = normalizeVolume(input);
  const [rx, ry, rz] = volume.resolution;
  const size = voxelSize(volume);
  const active = (x: number, y: number, z: number) => {
    const value = clippedDensity(volume, x, y, z);
    return value >= volume.threshold && value > 0;
  };
  const vertices: Vec3[] = [];
  const vertexIndex = new Map<string, number>();
  const faces: number[][] = [];
  const weld = (point: Vec3) => {
    const key = point.map((axis) => axis.toFixed(6)).join(',');
    let index = vertexIndex.get(key);
    if (index === undefined) {
      index = vertices.length;
      vertexIndex.set(key, index);
      vertices.push(point);
    }
    return index;
  };
  for (let z = 0; z < rz; z++) {
    for (let y = 0; y < ry; y++) {
      for (let x = 0; x < rx; x++) {
        if (!active(x, y, z)) continue;
        const centre = voxelCenter(volume, x, y, z);
        for (const face of FACE_CORNERS) {
          if (active(x + face.offset[0], y + face.offset[1], z + face.offset[2])) continue;
          faces.push(
            face.corners.map((corner) =>
              weld([
                centre[0] + corner[0] * size[0],
                centre[1] + corner[1] * size[1],
                centre[2] + corner[2] * size[2],
              ]),
            ),
          );
        }
      }
    }
  }
  return faces.length > 0 ? { vertices, faces } : null;
}
