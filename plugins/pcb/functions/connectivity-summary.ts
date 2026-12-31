import { type Board, ratsnest } from './board';

export function connectivitySummary(board: Board): {
  unrouted: number;
  totalConnections: number;
  percent: number;
} {
  const unrouted = ratsnest(board).length;
  // Total pad-to-pad connections a fully routed board needs: pads per net − 1.
  const padsPerNet = new Map<number, number>();
  for (const footprint of board.footprints)
    for (const pad of footprint.pads)
      if (pad.netId) padsPerNet.set(pad.netId, (padsPerNet.get(pad.netId) ?? 0) + 1);
  const totalConnections = [...padsPerNet.values()].reduce(
    (sum, count) => sum + Math.max(0, count - 1),
    0,
  );
  const percent =
    totalConnections === 0
      ? 100
      : Math.max(0, Math.min(100, ((totalConnections - unrouted) / totalConnections) * 100));
  return { unrouted, totalConnections, percent };
}
