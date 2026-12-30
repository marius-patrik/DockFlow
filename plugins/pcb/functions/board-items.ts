import type { Board } from './board';
import type { BoardItem } from './board-navigation';
import { boundsOf } from './board-navigation-bounds-of';
import { centreOf } from './board-navigation-centre-of';

const rotate = (x: number, y: number, angleDeg: number): [number, number] => {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return [x * cos - y * sin, x * sin + y * cos];
};

/** Every selectable board item with bounds, in stable catalogue order. */
export function boardItems(board: Board): BoardItem[] {
  const items: BoardItem[] = [];
  const netName = new Map(board.nets.map((net) => [net.id, net.name]));
  for (const fp of board.footprints) {
    const hw = Math.max(fp.courtyardWidth, 0.1) / 2;
    const hh = Math.max(fp.courtyardHeight, 0.1) / 2;
    const corners = (
      [
        [-hw, -hh],
        [hw, -hh],
        [hw, hh],
        [-hw, hh],
      ] as Array<[number, number]>
    ).map(([x, y]) => {
      const [rx, ry] = rotate(x, y, fp.angle || 0);
      return [fp.x + rx, fp.y + ry] as [number, number];
    });
    const bounds = boundsOf(corners);
    items.push({
      uuid: fp.uuid,
      kind: 'footprint',
      label: fp.reference,
      layer: fp.layer,
      bounds,
      centre: [fp.x, fp.y],
    });
    for (const pad of fp.pads) {
      const [rx, ry] = rotate(pad.x, pad.y, fp.angle || 0);
      const cx = fp.x + rx;
      const cy = fp.y + ry;
      const pb = boundsOf([[cx, cy]], Math.max(pad.width, pad.height) / 2);
      items.push({
        uuid: `${fp.uuid}:pad:${pad.number}`,
        kind: 'pad',
        label: `${fp.reference}.${pad.number}`,
        layer: pad.layers[0] ?? fp.layer,
        netId: pad.netId,
        bounds: pb,
        centre: [cx, cy],
      });
    }
  }
  for (const track of board.tracks) {
    const bounds = boundsOf([track.start, track.end], track.width / 2);
    items.push({
      uuid: track.uuid,
      kind: 'track',
      label: netName.get(track.netId) ?? `net ${track.netId}`,
      layer: track.layer,
      netId: track.netId,
      bounds,
      centre: centreOf(bounds),
    });
  }
  for (const via of board.vias) {
    const bounds = boundsOf([[via.x, via.y]], via.size / 2);
    items.push({
      uuid: via.uuid,
      kind: 'via',
      label: netName.get(via.netId) ?? `net ${via.netId}`,
      layer: via.layers[0],
      netId: via.netId,
      bounds,
      centre: [via.x, via.y],
    });
  }
  for (const zone of board.zones) {
    const bounds = boundsOf(zone.polygon);
    items.push({
      uuid: zone.uuid,
      kind: 'zone',
      label: zone.name ?? netName.get(zone.netId) ?? `net ${zone.netId}`,
      layer: zone.layer,
      netId: zone.netId,
      bounds,
      centre: centreOf(bounds),
    });
  }
  for (const graphic of board.graphics) {
    const points = graphic.polygon?.length ? graphic.polygon : [graphic.start, graphic.end];
    const bounds = boundsOf(points, Math.max(graphic.width, 0.05) / 2);
    const isText = graphic.kind === 'text' || graphic.kind === 'textbox';
    items.push({
      uuid: graphic.uuid,
      kind: isText ? 'text' : 'graphic',
      label: graphic.text ?? graphic.kind,
      layer: graphic.layer,
      ...(graphic.netId !== undefined ? { netId: graphic.netId } : {}),
      bounds,
      centre: centreOf(bounds),
    });
  }
  return items;
}
