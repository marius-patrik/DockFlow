import type { Board } from './board';
import { normalizeAngle } from './normalize-angle';
import type { Point } from './placement-depth';
import { round6 } from './placement-depth-round6';

export function transformBoardItems(
  board: Board,
  members: Set<string>,
  mapPoint: (point: Point) => Point,
  angleDelta: number,
): { board: Board; moved: string[]; skippedLocked: string[] } {
  const moved: string[] = [];
  const skippedLocked: string[] = [];
  const visit = (uuid: string, locked: boolean | undefined) => {
    if (!members.has(uuid)) return false;
    if (locked) {
      skippedLocked.push(uuid);
      return false;
    }
    moved.push(uuid);
    return true;
  };
  const footprints = board.footprints.map((fp) => {
    if (!visit(fp.uuid, fp.locked)) return fp;
    const [x, y] = mapPoint([fp.x, fp.y]);
    return { ...fp, x: round6(x), y: round6(y), angle: normalizeAngle(fp.angle + angleDelta) };
  });
  const tracks = board.tracks.map((track) =>
    visit(track.uuid, track.locked)
      ? { ...track, start: mapPoint(track.start), end: mapPoint(track.end) }
      : track,
  );
  const vias = board.vias.map((via) => {
    if (!visit(via.uuid, via.locked)) return via;
    const [x, y] = mapPoint([via.x, via.y]);
    return { ...via, x: round6(x), y: round6(y) };
  });
  const graphics = board.graphics.map((graphic) =>
    visit(graphic.uuid, graphic.locked)
      ? {
          ...graphic,
          start: mapPoint(graphic.start),
          end: mapPoint(graphic.end),
          ...(graphic.mid ? { mid: mapPoint(graphic.mid) } : {}),
          ...(graphic.polygon ? { polygon: graphic.polygon.map(mapPoint) } : {}),
          ...(angleDelta ? { angle: normalizeAngle((graphic.angle ?? 0) + angleDelta) } : {}),
        }
      : graphic,
  );
  const zones = board.zones.map((zone) =>
    visit(zone.uuid, undefined)
      ? {
          ...zone,
          polygon: zone.polygon.map(mapPoint),
          ...(zone.filledPolygons
            ? {
                filledPolygons: zone.filledPolygons.map((filled) => ({
                  ...filled,
                  polygon: filled.polygon.map(mapPoint),
                })),
              }
            : {}),
        }
      : zone,
  );
  return {
    board: { ...board, footprints, tracks, vias, graphics, zones },
    moved,
    skippedLocked,
  };
}
