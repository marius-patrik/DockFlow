import type { BlenderPerformance, BlenderSceneDocument } from './scene-types';
import { simplifiedTriangles } from './simplified-triangles';

export function simplifyPlan(document: BlenderSceneDocument, state: BlenderPerformance) {
  const limit = state.simplify.textureSizeLimit;
  const images = (document.images ?? []).map((image) => {
    const scale = state.simplify.enabled
      ? Math.min(1, limit / Math.max(image.width, image.height, 1))
      : 1;
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    return {
      id: image.id,
      name: image.name,
      from: [image.width, image.height] as const,
      to: [width, height] as const,
      bytes: Math.round(width * height * 4 * (4 / 3)),
    };
  });
  const particles = (document.particleSystems ?? []).map((system) => {
    const children = system.settings.childrenRender ?? 0;
    const scaled = state.simplify.enabled
      ? Math.round(children * state.simplify.childParticleRatio)
      : children;
    return { id: system.id, name: system.name, children, simplifiedChildren: scaled };
  });
  return {
    enabled: state.simplify.enabled,
    subdivLevelsViewport: state.simplify.subdivLevelsViewport,
    subdivLevelsRender: state.simplify.subdivLevelsRender,
    textureSizeLimit: limit,
    childParticleRatio: state.simplify.childParticleRatio,
    aoSteps: state.simplify.aoSteps,
    volumeSteps: state.simplify.volumeSteps,
    cullCameraFrustum: state.simplify.cullCameraFrustum,
    images,
    particles,
    ...simplifiedTriangles(document, state),
  };
}
