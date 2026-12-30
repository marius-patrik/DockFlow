import type { Board, Track, Via } from '../board';
import type { BoardDesignSetup } from '../board-setup';
import { placeVia } from './place-via';
import { routePath } from './route-path';
import type { CornerMode, Point, ViaType } from './routing-types';
import { tracksFromPath } from './tracks-from-path';

/** Route, switch layer at a point (automatic via), continue routing. */
export function routeWithLayerSwitch(
  board: Board,
  start: Point,
  viaAt: Point,
  end: Point,
  options: {
    width: number;
    fromLayer: string;
    toLayer: string;
    netId: number;
    cornerMode?: CornerMode | undefined;
    viaType?: ViaType | undefined;
    setup?: BoardDesignSetup | undefined;
  },
): { board: Board; tracks: Track[]; via: Via; valid: boolean; reason?: string } {
  const placed = placeVia(
    board,
    viaAt,
    options.netId,
    options.viaType ?? 'through',
    options.fromLayer,
    options.toLayer,
    options.setup,
  );
  const tracks = [
    ...tracksFromPath(
      routePath(start, viaAt, options.cornerMode ?? '45', false),
      options.width,
      options.fromLayer,
      options.netId,
    ),
    ...tracksFromPath(
      routePath(viaAt, end, options.cornerMode ?? '45', false),
      options.width,
      options.toLayer,
      options.netId,
    ),
  ];
  return {
    board: placed.valid ? { ...placed.board, tracks: [...placed.board.tracks, ...tracks] } : board,
    tracks,
    via: placed.via,
    valid: placed.valid,
    ...(placed.reason ? { reason: placed.reason } : {}),
  };
}
