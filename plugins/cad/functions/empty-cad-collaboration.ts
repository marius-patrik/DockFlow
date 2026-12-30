import type { CadCollaborationState } from './collaboration';

export function emptyCadCollaboration(
  designId: number,
  ownerId: string,
  ownerName: string,
): CadCollaborationState {
  return {
    designId,
    ownerId,
    ownerName,
    shares: [],
    links: [],
    comments: [],
    activity: [],
    lock: null,
    updatedAt: new Date().toISOString(),
  };
}
