import { rooms } from './room-hub';

/** Test/ops visibility: live room count and revision. */
export function collaborationRoomStats(): { rooms: number; revisions: Record<string, number> } {
  return {
    rooms: rooms.size,
    revisions: Object.fromEntries([...rooms.entries()].map(([id, room]) => [id, room.revision])),
  };
}
