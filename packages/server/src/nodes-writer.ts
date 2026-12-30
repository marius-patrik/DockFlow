import type { NodeBackfillKind } from './nodes-backfill';
import type { requireDb } from './require-db';

export type Db = ReturnType<typeof requireDb>;

export interface NodeIdentityInput {
  ownerId: string;
  kind: NodeBackfillKind;
  sourceId: number;
  name: string;
  workspaceId?: string;
}
