import { WORKSPACE_ROLES, type WorkspaceRole } from '@dockflow/client/db/workspace-schema';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { workspaceRoleAtLeast } from '../workspace-rls';
import { extractWorkspaceIds } from './extract-workspace-ids';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Session fields a per-user token carries (owner-session.ts). */
export interface McpWorkspaceSession {
  session?: { id: string } | undefined;
  user?: { id: string } | undefined;
  mcpWorkspaceId?: unknown;
  mcpWorkspaceRole?: unknown;
}

/** Live membership lookup: the owner's current role, or null. */
export type WorkspaceRoleLookup = (
  userId: string,
  workspaceId: string,
) => Promise<WorkspaceRole | null>;

/**
 * Workspace-binding gate for one MCP tool call (database.md §22).
 * Interactive, operator and unbound-token sessions pass. A bound
 * token (`mcpWorkspaceId` set at mint) is fail-closed:
 *
 * - the call must name exactly the bound workspace — every
 *   `workspaceId` anywhere in the input must equal it, and a call
 *   naming no workspace at all is refused, because account-wide
 *   tools would reach data outside the bound workspace;
 * - membership is re-checked live on every call, so removing the
 *   owner from the workspace (or dropping their role below the
 *   role held at mint time) denies the very next call — the token
 *   dies with the membership, mid-session included;
 * - a malformed binding, or a membership check that cannot run,
 *   denies rather than widening access.
 */
export async function mcpWorkspaceDenial(
  session: McpWorkspaceSession | null,
  input: unknown,
  lookupRole: WorkspaceRoleLookup,
): Promise<string | null> {
  const isToken = session?.session?.id.startsWith('mcp-token:') ?? false;
  if (!isToken) return null;
  const bound = session?.mcpWorkspaceId;
  const boundRole = session?.mcpWorkspaceRole;
  if (bound === undefined || bound === null) {
    return boundRole === undefined || boundRole === null
      ? null
      : 'MCP token workspace binding is malformed; mint a new token';
  }
  if (
    typeof bound !== 'string' ||
    !UUID_RE.test(bound) ||
    typeof boundRole !== 'string' ||
    !(WORKSPACE_ROLES as readonly string[]).includes(boundRole)
  ) {
    return 'MCP token workspace binding is malformed; mint a new token';
  }
  const named = extractWorkspaceIds(input);
  if (named.length === 0) {
    return (
      `MCP token is bound to workspace ${bound}; this tool call names no workspace, ` +
      'so it is refused (bound tokens only reach their workspace — pass workspaceId explicitly)'
    );
  }
  const foreign = named.find((id) => id.toLowerCase() !== bound.toLowerCase());
  if (foreign !== undefined) {
    return `MCP token is bound to workspace ${bound} and cannot access workspace ${foreign}`;
  }
  const userId = session?.user?.id;
  if (!userId) return 'MCP token workspace binding cannot be verified; sign in required';
  let liveRole: WorkspaceRole | null;
  try {
    liveRole = await lookupRole(userId, bound);
  } catch (error) {
    ignoreCaughtError(
      'mcp workspace denial membership lookup',
      error,
      'unverifiable membership fails closed for bound tokens',
    );
    return 'MCP token workspace membership could not be verified; call refused';
  }
  if (!liveRole || !(WORKSPACE_ROLES as readonly string[]).includes(liveRole)) {
    return `MCP token is bound to workspace ${bound}, but its owner is no longer a member; the token is dead`;
  }
  if (!workspaceRoleAtLeast(liveRole, boundRole as WorkspaceRole)) {
    return (
      `MCP token was minted at workspace role '${boundRole}' and its owner now holds ` +
      `'${liveRole}' in workspace ${bound}; the token is dead`
    );
  }
  return null;
}
