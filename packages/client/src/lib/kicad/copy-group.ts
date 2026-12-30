import type { Board, BoardGroup } from './board';
import { nextReference } from './next-reference';
import type { GroupTransformResult, Point } from './placement-depth';
import { groupOf } from './placement-depth-group-of';
import { round6 } from './placement-depth-round6';
import { newUuid } from './schematic';

/** Copy a group offset by dx/dy; footprints get next references, nets kept. */
export function copyGroup(
  board: Board,
  groupUuid: string,
  dx: number,
  dy: number,
): GroupTransformResult {
  const group = groupOf(board, groupUuid);
  const members = new Set(group.members);
  const created: string[] = [];
  const taken = new Set<string>();
  const idMap = new Map<string, string>();
  const mint = (uuid: string) => {
    const next = newUuid();
    idMap.set(uuid, next);
    created.push(next);
    return next;
  };
  const footprints = board.footprints
    .filter((fp) => members.has(fp.uuid))
    .map((fp) => {
      const reference = nextReference(board, fp.reference, taken);
      taken.add(reference);
      return {
        ...fp,
        uuid: mint(fp.uuid),
        reference,
        x: round6(fp.x + dx),
        y: round6(fp.y + dy),
        locked: undefined,
        pads: fp.pads.map((pad) => ({ ...pad, layers: [...pad.layers], uuid: newUuid() })),
        ...(fp.fields ? { fields: { ...fp.fields } } : {}),
      };
    });
  const tracks = board.tracks
    .filter((track) => members.has(track.uuid))
    .map((track) => ({
      ...track,
      uuid: mint(track.uuid),
      locked: undefined,
      start: [round6(track.start[0] + dx), round6(track.start[1] + dy)] as Point,
      end: [round6(track.end[0] + dx), round6(track.end[1] + dy)] as Point,
    }));
  const vias = board.vias
    .filter((via) => members.has(via.uuid))
    .map((via) => ({
      ...via,
      uuid: mint(via.uuid),
      locked: undefined,
      x: round6(via.x + dx),
      y: round6(via.y + dy),
    }));
  const graphics = board.graphics
    .filter((graphic) => members.has(graphic.uuid))
    .map((graphic) => ({
      ...graphic,
      uuid: mint(graphic.uuid),
      locked: undefined,
      start: [round6(graphic.start[0] + dx), round6(graphic.start[1] + dy)] as Point,
      end: [round6(graphic.end[0] + dx), round6(graphic.end[1] + dy)] as Point,
      ...(graphic.polygon
        ? {
            polygon: graphic.polygon.map(([x, y]) => [round6(x + dx), round6(y + dy)] as Point),
          }
        : {}),
    }));
  const copy: BoardGroup = {
    uuid: newUuid(),
    name: `${group.name} copy`,
    members: group.members
      .map((uuid) => idMap.get(uuid))
      .filter((uuid): uuid is string => Boolean(uuid)),
  };
  return {
    board: {
      ...board,
      footprints: [...board.footprints, ...footprints],
      tracks: [...board.tracks, ...tracks],
      vias: [...board.vias, ...vias],
      graphics: [...board.graphics, ...graphics],
      groups: [...(board.groups ?? []), copy],
    },
    moved: [],
    skippedLocked: [],
    created,
    group: copy,
  };
}
