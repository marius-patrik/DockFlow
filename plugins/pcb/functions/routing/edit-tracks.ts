import type { Board } from '../board';

export function editTracks(
  board: Board,
  uuids: string[],
  edit: { widthMm?: number | undefined; layer?: string },
): Board {
  const set = new Set(uuids);
  return {
    ...board,
    tracks: board.tracks.map((track) =>
      set.has(track.uuid)
        ? {
            ...track,
            ...(edit.widthMm && edit.widthMm > 0 ? { width: edit.widthMm } : {}),
            ...(edit.layer ? { layer: edit.layer } : {}),
          }
        : track,
    ),
  };
}
