import type { Session } from '../auth';
import { type TokenBinding, type UserRow } from './owner-session';

export function bearerSession(
  row: UserRow,
  sessionId: string,
  binding: TokenBinding = {},
): Session {
  return {
    user: row,
    session: {
      id: sessionId,
      userId: row.id,
      token: '',
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      createdAt: new Date(),
      updatedAt: new Date(),
      ipAddress: null,
      userAgent: 'dockflow-mcp',
    },
    ...(binding.mcpScopes === undefined ? {} : { mcpScopes: binding.mcpScopes }),
    ...(binding.mcpWorkspaceId === undefined
      ? {}
      : { mcpWorkspaceId: binding.mcpWorkspaceId, mcpWorkspaceRole: binding.mcpWorkspaceRole }),
  } as unknown as Session;
}
