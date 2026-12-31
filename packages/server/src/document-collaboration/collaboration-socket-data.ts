import { makeAuthor } from '@dockflow/plugin-document/functions/make-author';
import type { CollaborationSocketData } from './room-hub';

export function collaborationSocketData(
  documentId: string,
  userId: string,
  displayName: string,
): CollaborationSocketData {
  return {
    kind: 'document-collaboration',
    documentId: documentId.slice(0, 256),
    author: makeAuthor(userId, displayName || 'Collaborator'),
  };
}
