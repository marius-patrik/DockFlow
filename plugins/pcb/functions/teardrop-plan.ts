import { type Board, padPosition } from './board';
import type { BoardDesignSetup, TeardropShape } from './board-setup';
import type { TeardropItem } from './design-rule-settings';
import { resolveTeardropSettings } from './resolve-teardrop-settings';

function teardropPolygon(
  center: [number, number],
  radiusMm: number,
  direction: [number, number],
  shape: TeardropShape,
): { polygon: Array<[number, number]>; lengthMm: number } {
  const norm = Math.hypot(direction[0], direction[1]) || 1;
  const unit: [number, number] = [direction[0] / norm, direction[1] / norm];
  const normal: [number, number] = [-unit[1], unit[0]];
  const lengthMm = Math.min(shape.lengthRatio * radiusMm, shape.maxLengthMm);
  const halfWidth = (shape.widthRatio * radiusMm * 2) / 2;
  const tip: [number, number] = [
    center[0] + unit[0] * (radiusMm + lengthMm),
    center[1] + unit[1] * (radiusMm + lengthMm),
  ];
  const shoulder = (side: 1 | -1): [number, number] => [
    center[0] + normal[0] * halfWidth * side,
    center[1] + normal[1] * halfWidth * side,
  ];
  if (!shape.curved) return { polygon: [tip, shoulder(1), shoulder(-1)], lengthMm };
  const polygon: Array<[number, number]> = [tip];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const angle = Math.PI * (0.5 + t);
    const along = Math.cos(angle) * radiusMm;
    const across = Math.sin(angle) * halfWidth;
    polygon.push([
      center[0] + unit[0] * along + normal[0] * across,
      center[1] + unit[1] * along + normal[1] * across,
    ]);
  }
  return { polygon, lengthMm };
}

/**
 * Every pad/via a track ends on, with its resolved teardrop. A track
 * end counts as connected within 0.01mm of the pad/via centre on a
 * shared layer; the teardrop points along that track.
 */
export function teardropPlan(board: Board, setup: BoardDesignSetup): TeardropItem[] {
  const netName = (netId: number) => board.nets.find((net) => net.id === netId)?.name ?? '';
  const connectedTrack = (center: [number, number], layers: string[]) =>
    board.tracks.find(
      (track) =>
        layers.includes(track.layer) &&
        [track.start, track.end].some(
          (end) => Math.hypot(end[0] - center[0], end[1] - center[1]) <= 0.01,
        ),
    );
  const directionFrom = (
    center: [number, number],
    track: Board['tracks'][number],
  ): [number, number] => {
    const atStart = Math.hypot(track.start[0] - center[0], track.start[1] - center[1]) <= 0.01;
    const far = atStart ? track.end : track.start;
    return [far[0] - center[0], far[1] - center[1]];
  };
  const items: TeardropItem[] = [];
  for (const footprint of board.footprints)
    for (const pad of footprint.pads) {
      const label = `${footprint.reference}.${pad.number}`;
      const resolved = resolveTeardropSettings(setup, netName(pad.netId), { pad: label });
      if (!resolved.enabled || !resolved.pads) continue;
      const center = padPosition(footprint, pad);
      const track = connectedTrack(center, pad.layers);
      if (!track) continue;
      const radius = Math.max(pad.width, pad.height) / 2;
      const { polygon, lengthMm } = teardropPolygon(
        center,
        radius,
        directionFrom(center, track),
        resolved,
      );
      items.push({
        kind: 'pad',
        label,
        net: netName(pad.netId),
        layer: track.layer,
        polygon,
        lengthMm,
        decidedBy: resolved.decidedBy,
      });
    }
  for (const via of board.vias) {
    const resolved = resolveTeardropSettings(setup, netName(via.netId), { via: via.uuid });
    if (!resolved.enabled || !resolved.vias) continue;
    const center: [number, number] = [via.x, via.y];
    const track = connectedTrack(center, [...via.layers]);
    if (!track) continue;
    const { polygon, lengthMm } = teardropPolygon(
      center,
      via.size / 2,
      directionFrom(center, track),
      resolved,
    );
    items.push({
      kind: 'via',
      label: via.uuid,
      net: netName(via.netId),
      layer: track.layer,
      polygon,
      lengthMm,
      decidedBy: resolved.decidedBy,
    });
  }
  return items;
}
