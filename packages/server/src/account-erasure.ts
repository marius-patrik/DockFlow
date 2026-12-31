import type { sql } from 'drizzle-orm';

export interface AccountErasureWorkspace {
  id: string;
  slug: string;
  kind: string;
  ownerId: string;
  /** Every member account id, the erasing account included when member. */
  memberIds: readonly string[];
}

export interface AccountErasureTransfer {
  workspaceId: string;
  toUserId: string;
}

export type AccountErasureRefusal =
  | { code: 'email-mismatch' }
  | { code: 'install-owner' }
  | { code: 'shared-workspace-owner'; workspaceId: string; slug: string }
  | { code: 'transfer-target-not-member'; workspaceId: string; slug: string }
  | { code: 'transfer-unknown-workspace'; workspaceId: string };

export interface AccountErasurePlan {
  /** Workspaces hard-erased with the account (personal + sole-member). */
  eraseWorkspaceIds: string[];
  /** Shared workspaces handed to an existing member first. */
  transfers: AccountErasureTransfer[];
  /** Other people's workspaces the account merely leaves. */
  leaveWorkspaceIds: string[];
}

export interface SqlExecutor {
  execute: (query: ReturnType<typeof sql>) => Promise<{ rows: Record<string, unknown>[] }>;
}

export interface AccountErasureResult {
  userId: string;
  erasedWorkspaceIds: string[];
  transferredWorkspaceIds: string[];
  leftWorkspaceIds: string[];
  /** Neighbour nodes lifted to the root instead of cascade-deleted. */
  reparentedNeighbourNodes: number;
  /** Rows present immediately before deletion, by surface. */
  counts: {
    sessions: number;
    mcpTokens: number;
    keychainVaults: number;
    keychainItems: number;
    keychainShares: number;
    idempotencyKeys: number;
    verificationRows: number;
  };
}
