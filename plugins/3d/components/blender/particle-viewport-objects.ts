import * as Three from 'three';
import { evaluateParticleSystem } from '../../functions/particles';
import type { Vec3 } from '../../functions/scene-types/part-01';
import type { BlenderObject } from '../../functions/scene-types/part-02';
import type { BlenderSceneDocument } from '../../functions/scene-types/part-04';

/** Particle/hair viewport echo (slice 28): same engine as the server,
 * points for emitters (velocity streaks for line/path), line segments
 * for hair strands. Hidden / render-none systems draw nothing. */
export function particleViewportObjects(
  doc: BlenderSceneDocument,
  object: BlenderObject,
  frame: number,
  color: string,
): Three.Object3D[] {
  const objects: Three.Object3D[] = [];
  for (const system of doc.particleSystems ?? []) {
    if (system.objectId !== object.id || !system.showViewport) continue;
    if (system.settings.renderType === 'none') continue;
    const evaluation = evaluateParticleSystem(doc, system, frame);
    if (evaluation.particles.length) {
      const geometry = new Three.BufferGeometry();
      geometry.setAttribute(
        'position',
        new Three.Float32BufferAttribute(
          evaluation.particles.flatMap((particle) => particle.position),
          3,
        ),
      );
      const points = new Three.Points(
        geometry,
        new Three.PointsMaterial({
          color,
          size: Math.max(0.01, system.settings.size * 2),
          sizeAttenuation: true,
        }),
      );
      points.userData.blenderId = object.id;
      objects.push(points);
      if (system.settings.renderType === 'line' || system.settings.renderType === 'path') {
        const streaks: number[] = [];
        for (const particle of evaluation.particles) {
          streaks.push(
            ...particle.position,
            particle.position[0] - particle.velocity[0] * 0.05,
            particle.position[1] - particle.velocity[1] * 0.05,
            particle.position[2] - particle.velocity[2] * 0.05,
          );
        }
        const streakGeometry = new Three.BufferGeometry();
        streakGeometry.setAttribute('position', new Three.Float32BufferAttribute(streaks, 3));
        const lines = new Three.LineSegments(
          streakGeometry,
          new Three.LineBasicMaterial({ color, transparent: true, opacity: 0.6 }),
        );
        lines.userData.blenderId = object.id;
        objects.push(lines);
      }
    }
    if (evaluation.strands.length) {
      const segments: number[] = [];
      for (const strand of evaluation.strands) {
        for (let i = 0; i + 1 < strand.points.length; i++) {
          segments.push(...(strand.points[i] as Vec3), ...(strand.points[i + 1] as Vec3));
        }
      }
      const geometry = new Three.BufferGeometry();
      geometry.setAttribute('position', new Three.Float32BufferAttribute(segments, 3));
      const lines = new Three.LineSegments(
        geometry,
        new Three.LineBasicMaterial({ color, transparent: true, opacity: 0.85 }),
      );
      lines.userData.blenderId = object.id;
      objects.push(lines);
    }
  }
  return objects;
}
