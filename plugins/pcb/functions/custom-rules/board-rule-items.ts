import { type Board, netName, padLayer, padPosition } from '../board';
import type { BoardDesignSetup } from '../board-setup';
import { resolveNetClass } from '../resolve-net-class';
import type { RuleItem } from './custom-rules-types';
import { emptyRuleItem } from './empty-rule-item';

export function boardRuleItems(
  board: Board,
  setup: BoardDesignSetup,
): Array<{ item: RuleItem; label: string }> {
  const items: Array<{ item: RuleItem; label: string }> = [];
  const netClassOf = (netId: number) => resolveNetClass(setup, netName(board, netId)).name;
  for (const track of board.tracks)
    items.push({
      label: `track ${netName(board, track.netId)}`,
      item: emptyRuleItem({
        type: 'track',
        net: netName(board, track.netId),
        netClass: netClassOf(track.netId),
        layer: track.layer,
        widthMm: track.width,
        x: track.start[0],
        y: track.start[1],
      }),
    });
  for (const via of board.vias)
    items.push({
      label: `via ${netName(board, via.netId)}`,
      item: emptyRuleItem({
        type: 'via',
        net: netName(board, via.netId),
        netClass: netClassOf(via.netId),
        layer: via.layers[0],
        holeMm: via.drill,
        diameterMm: via.size,
        x: via.x,
        y: via.y,
      }),
    });
  for (const footprint of board.footprints) {
    items.push({
      label: `footprint ${footprint.reference}`,
      item: emptyRuleItem({
        type: 'footprint',
        layer: footprint.layer,
        reference: footprint.reference,
        value: footprint.value,
        x: footprint.x,
        y: footprint.y,
      }),
    });
    for (const pad of footprint.pads) {
      const [x, y] = padPosition(footprint, pad);
      items.push({
        label: `pad ${footprint.reference}.${pad.number}`,
        item: emptyRuleItem({
          type: pad.drill ? 'hole' : 'pad',
          net: netName(board, pad.netId),
          netClass: netClassOf(pad.netId),
          layer: padLayer(footprint, pad),
          reference: footprint.reference,
          value: footprint.value,
          widthMm: Math.max(pad.width, pad.height),
          holeMm: pad.drill ?? 0,
          diameterMm: Math.min(pad.width, pad.height),
          x,
          y,
        }),
      });
    }
  }
  for (const zone of board.zones)
    items.push({
      label: `zone ${zone.name ?? netName(board, zone.netId)}`,
      item: emptyRuleItem({
        type: 'zone',
        net: netName(board, zone.netId),
        netClass: netClassOf(zone.netId),
        layer: zone.layer,
        x: zone.polygon[0]?.[0] ?? 0,
        y: zone.polygon[0]?.[1] ?? 0,
      }),
    });
  for (const graphic of board.graphics)
    items.push({
      label: `${graphic.kind} ${graphic.layer}`,
      item: emptyRuleItem({
        type: graphic.kind === 'text' ? 'text' : 'graphic',
        layer: graphic.layer,
        value: graphic.text ?? '',
        widthMm: graphic.width,
        x: graphic.start[0],
        y: graphic.start[1],
      }),
    });
  return items;
}
