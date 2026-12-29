import path from 'node:path';
import { trashRootForUser } from './trash-root-for-user';

/** Absolute payload path for one entry (id already validated). */
export function trashPayloadPath(userId: string, id: string): string {
  return path.join(trashRootForUser(userId), id, 'payload');
}
