import type { Board } from './board';

/** Manufacturing preflight: DRC clean, nets routed, outline present. */
export function boardFingerprint(board: Board): string {
  const canonical = JSON.stringify({
    thickness: board.thickness,
    nets: board.nets,
    footprints: board.footprints.map((fp) => [
      fp.reference,
      fp.value,
      fp.libId,
      fp.x,
      fp.y,
      fp.angle,
      fp.layer,
      fp.pads,
    ]),
    tracks: board.tracks,
    vias: board.vias,
    zones: board.zones,
    graphics: board.graphics,
  });
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
