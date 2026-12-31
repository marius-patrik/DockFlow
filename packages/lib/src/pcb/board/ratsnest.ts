import type { Board, CopperNode } from '@dockflow/lib/pcb/board/board-types';
import { copperNodes } from '@dockflow/lib/pcb/board/copper-nodes';
import { near } from '@dockflow/lib/pcb/board/near';
import { netName } from '@dockflow/lib/pcb/board/net-name';
import { pointSegmentDistance } from '@dockflow/lib/pcb/board/point-segment-distance';

/** Union-find over copper; returns pad groups still needing connection. */
export function ratsnest(board: Board): Array<{
  netId: number;
  net: string;
  from: [number, number];
  to: [number, number];
  fromRef: string;
  toRef: string;
}> {
  const nodes = copperNodes(board);
  const parent = new Map(nodes.map((node) => [node.key, node.key]));
  const find = (key: string): string => {
    let root = key;
    while (parent.get(root) !== root) root = parent.get(root) as string;
    parent.set(key, root);
    return root;
  };
  const union = (a: string, b: string) => parent.set(find(a), find(b));
  board.tracks.forEach((_, i) => {
    union(`track${i}a`, `track${i}b`);
  });
  board.vias.forEach((via, i) => {
    union(`via${i}:${via.layers[0]}`, `via${i}:${via.layers[1]}`);
  });
  for (const a of nodes) {
    for (const b of nodes) {
      if (a.key >= b.key || a.netId !== b.netId) continue;
      const sameSpot = near(a, b);
      const onTrack = board.tracks.some(
        (track) =>
          track.netId === a.netId &&
          track.layer === a.layer &&
          pointSegmentDistance(a.x, a.y, track.start, track.end) <=
            Math.max(0.35, track.width / 2) &&
          pointSegmentDistance(b.x, b.y, track.start, track.end) <= Math.max(0.35, track.width / 2),
      );
      if ((sameSpot && (a.layer === b.layer || a.key.startsWith('pad'))) || onTrack)
        union(a.key, b.key);
    }
  }
  const lines: ReturnType<typeof ratsnest> = [];
  const byNet = new Map<number, CopperNode[]>();
  for (const node of nodes.filter(
    (n) =>
      (n.ref && n.layer === 'F.Cu') ||
      (n.ref && !nodes.some((o) => o.ref === n.ref && o.layer === 'F.Cu')),
  )) {
    byNet.set(node.netId, [...(byNet.get(node.netId) ?? []), node]);
  }
  for (const [netId, pads] of byNet) {
    const groups = new Map<string, CopperNode[]>();
    for (const pad of pads) groups.set(find(pad.key), [...(groups.get(find(pad.key)) ?? []), pad]);
    const reps = [...groups.values()].map((group) => group[0] as CopperNode);
    for (let i = 1; i < reps.length; i++) {
      const from = reps[0] as CopperNode;
      const to = reps[i] as CopperNode;
      lines.push({
        netId,
        net: netName(board, netId),
        from: [from.x, from.y],
        to: [to.x, to.y],
        fromRef: from.ref ?? '',
        toRef: to.ref ?? '',
      });
    }
  }
  return lines;
}
