import { cameraFieldOfView } from './camera-field-of-view';
import type { BlenderCamera, Vec3 } from './scene-types';

/** Frustum corner points in camera local space (looking down -Z, as
 * in Blender/glTF), near plane first, for the viewport helper. The
 * far plane is capped for display so a 100 m clip stays readable. */
export function cameraFrustumCorners(
  camera: BlenderCamera,
  aspect = 16 / 9,
  farCap = 4,
): { near: Vec3[]; far: Vec3[] } {
  const far = Math.min(camera.clipEnd, farCap);
  const rectAt = (distance: number): Vec3[] => {
    let halfWidth: number;
    let halfHeight: number;
    if (camera.type === 'orthographic') {
      halfWidth = camera.orthoScale / 2;
      halfHeight = halfWidth / aspect;
    } else {
      const fov = cameraFieldOfView(camera, aspect);
      halfWidth = Math.tan(fov.horizontal / 2) * distance;
      halfHeight = Math.tan(fov.vertical / 2) * distance;
    }
    const cx = camera.shiftX * halfWidth * 2;
    const cy = camera.shiftY * halfHeight * 2;
    return [
      [cx - halfWidth, cy - halfHeight, -distance],
      [cx + halfWidth, cy - halfHeight, -distance],
      [cx + halfWidth, cy + halfHeight, -distance],
      [cx - halfWidth, cy + halfHeight, -distance],
    ];
  };
  return { near: rectAt(camera.clipStart), far: rectAt(far) };
}
