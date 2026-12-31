import type { BlenderTracking } from './scene-types';

export function exportTracking(tracking: BlenderTracking): { json: string; usd: string } {
  const json = JSON.stringify(
    {
      clip: tracking.clip,
      solve: tracking.solve,
      tracks: tracking.tracks.map((t) => ({
        name: t.name,
        markers: t.markers,
        parentObject: t.parentObject,
      })),
      masks: tracking.masks,
    },
    null,
    2,
  );
  const lines = [
    '#usda 1.0',
    `def Camera "${tracking.sceneSetup.cameraName.replace(/\W+/g, '_')}"`,
    '{',
    `    float focalLength = ${tracking.solve.focalLength}`,
    '}',
  ];
  for (const track of tracking.tracks) {
    lines.push(`def Xform "${track.name.replace(/\W+/g, '_')}"`, '{');
    for (const m of track.markers)
      lines.push(`    # frame ${m.frame}: (${m.x.toFixed(6)}, ${m.y.toFixed(6)})`);
    lines.push('}');
  }
  return { json, usd: lines.join('\n') };
}
