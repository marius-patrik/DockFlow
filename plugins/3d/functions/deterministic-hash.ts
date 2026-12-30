import { objectGeometry } from './object-geometry';
import { subdivLevels } from './performance-subdiv-levels';
import type { BlenderPerformance, BlenderSceneDocument } from './scene-types';

/** Deterministic evaluated-geometry hash: same scene state, same hash. */
export function deterministicHash(document: BlenderSceneDocument, state: BlenderPerformance) {
  const round = (v: number) => Math.round(v * 1e6) / 1e6;
  const summary = {
    simplify: state.simplify.enabled
      ? [state.simplify.subdivLevelsViewport, state.simplify.textureSizeLimit]
      : [null, null],
    objects: [...(document.objects ?? [])]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((o) => {
        const geo = objectGeometry(o);
        return [
          o.id,
          o.kind,
          o.visible ? 1 : 0,
          o.transform.position.map(round),
          o.transform.rotation.map(round),
          o.transform.scale.map(round),
          geo.vertices,
          geo.triangles,
          subdivLevels(o),
        ];
      }),
  };
  const text = JSON.stringify(summary);
  let fnv = 0x811c9dc5;
  let cyrb1 = 0xdeadbeef;
  let cyrb2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    fnv = Math.imul(fnv ^ ch, 0x01000193);
    cyrb1 = Math.imul(cyrb1 ^ ch, 2654435761);
    cyrb2 = Math.imul(cyrb2 ^ ch, 1597334677);
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  return `${hex(fnv)}${hex(cyrb1)}${hex(cyrb2)}`;
}
