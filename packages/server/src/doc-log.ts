export const DOC_VERSION_THROTTLE_MS = 10 * 60 * 1000;

export interface AppendDocUpdateInput {
  nodeId: string;
  workspaceId: string;
  actorId: string;
  /** Serialized document state; stored as the update payload + snapshot bytes. */
  payload: string;
  name?: string | null | undefined;
  now?: Date;
  /** Account coalesce window (`database.docUpdateCoalesceMs`); 0 = append every save. */
  coalesceMs?: number;
}

export interface AppendDocUpdateResult {
  appended: boolean;
  /** True when the save folded into the latest append (§19 coalescing). */
  coalesced?: boolean;
  versionNo: number | null;
  contentHash: string;
}
