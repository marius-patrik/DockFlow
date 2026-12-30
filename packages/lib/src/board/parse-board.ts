import { childList } from '../child-list';
import { childLists } from '../child-lists';
import { headOf } from '../head-of';
import { parseSexpr } from '../parse-sexpr';
import { scalarAt } from '../scalar-at';
import { newUuid } from '../schematic';
import { parsePageSetup } from '../schematic-graphics';
import type { SList } from '../sexpr';
import type { Board } from './board-types';
import { emptyBoard } from './empty-board';
import { KNOWN_HEADS } from './known-heads';
import { num } from './num';
import { parseFootprint } from './parse-footprint';
import { parseGraphic } from './parse-graphic';
import { parseZone } from './parse-zone';
import { pointOf } from './point-of';

export function parseBoard(text: string): Board {
  const root = parseSexpr(text);
  if (headOf(root) !== 'kicad_pcb') throw new Error('Not a KiCad board (.kicad_pcb)');
  const board = emptyBoard();
  const general = childList(root, 'general');
  if (general) board.thickness = num(childList(general, 'thickness'), 1) || 1.6;
  board.pageSetup = parsePageSetup(root);
  const layersNode = childList(root, 'layers');
  if (layersNode) {
    board.layers = layersNode.items
      .slice(1)
      .filter((n): n is SList => n.kind === 'list')
      .map((n) => ({ id: num(n, 0), name: scalarAt(n, 1) ?? '', type: scalarAt(n, 2) ?? 'user' }));
  }
  const setup = childList(root, 'setup');
  if (setup) {
    board.setupPreserved = setup.items
      .slice(1)
      .filter(
        (node) =>
          !['pad_to_mask_clearance', 'aux_axis_origin', 'grid_origin'].includes(headOf(node) ?? ''),
      );
    const aux = childList(setup, 'aux_axis_origin');
    const gridOrigin = childList(setup, 'grid_origin');
    if (aux || gridOrigin) board.origins = { board: pointOf(aux), drill: pointOf(gridOrigin) };
  }
  board.nets = [];
  for (const node of root.items.slice(1)) {
    const head = headOf(node);
    if (!head || !KNOWN_HEADS.has(head)) {
      board.preserved.push(node);
      continue;
    }
    if (node.kind !== 'list') continue;
    if (head === 'net') board.nets.push({ id: num(node, 1), name: scalarAt(node, 2) ?? '' });
    else if (head === 'footprint') board.footprints.push(parseFootprint(node));
    else if (head === 'segment') {
      const start = childList(node, 'start');
      const end = childList(node, 'end');
      board.tracks.push({
        uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
        start: [num(start, 1), num(start, 2)],
        end: [num(end, 1), num(end, 2)],
        width: num(childList(node, 'width'), 1) || 0.25,
        layer: scalarAt(childList(node, 'layer') ?? node, 1) ?? 'F.Cu',
        netId: num(childList(node, 'net'), 1),
        ...(node.items.some((n) => n.kind === 'atom' && n.value === 'locked')
          ? { locked: true }
          : {}),
      });
    } else if (head === 'via') {
      const at = childList(node, 'at');
      const layers = childList(node, 'layers');
      board.vias.push({
        uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
        x: num(at, 1),
        y: num(at, 2),
        size: num(childList(node, 'size'), 1) || 0.6,
        drill: num(childList(node, 'drill'), 1) || 0.3,
        layers: [scalarAt(layers ?? node, 1) ?? 'F.Cu', scalarAt(layers ?? node, 2) ?? 'B.Cu'],
        netId: num(childList(node, 'net'), 1),
        ...(node.items.some((n) => n.kind === 'atom' && n.value === 'locked')
          ? { locked: true }
          : {}),
      });
    } else if (head === 'group') {
      const membersNode = childList(node, 'members');
      board.groups = [
        ...(board.groups ?? []),
        {
          uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
          name: scalarAt(node, 1) ?? '',
          members: membersNode
            ? membersNode.items
                .slice(1)
                .map((n) => (n.kind === 'list' ? '' : n.value))
                .filter(Boolean)
            : [],
        },
      ];
    } else if (head === 'zone') {
      board.zones.push(parseZone(node));
    } else if (head === 'gr_poly') {
      const pts = childList(childList(node, 'pts') ? node : node, 'pts');
      const polygon = (pts ? childLists(pts, 'xy') : []).map(
        (xy) => [num(xy, 1), num(xy, 2)] as [number, number],
      );
      board.graphics.push({
        uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
        kind: 'polygon',
        layer: scalarAt(childList(node, 'layer') ?? node, 1) ?? 'F.Cu',
        start: polygon[0] ?? [0, 0],
        end: polygon[1] ?? [0, 0],
        width: num(childList(childList(node, 'stroke') ?? node, 'width'), 1),
        polygon,
        filled: scalarAt(childList(node, 'fill') ?? node, 1) === 'solid',
        ...(node.items.some((n) => n.kind === 'atom' && n.value === 'locked')
          ? { locked: true }
          : {}),
      });
    } else if (
      head.startsWith('gr_') ||
      head === 'dimension' ||
      head === 'image' ||
      head === 'table'
    ) {
      board.graphics.push(parseGraphic(node, head));
    }
  }
  if (!board.nets.some((net) => net.id === 0)) board.nets.unshift({ id: 0, name: '' });
  return board;
}
