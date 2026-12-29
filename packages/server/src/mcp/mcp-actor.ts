/**
 * MCP actor identity for audit (database.md §22): per-user token
 * sessions carry `mcp-token:<tokenId>` as their session id
 * (`owner-session.ts`), so a write through a token audits as
 * `actor_type='token'` with the token id; interactive/operator
 * sessions audit as the user. The secret never appears here.
 */
export function mcpActor(
  session: { user: { id: string }; session?: { id: string } | undefined } | null,
): {
  actorType: 'user' | 'token';
  actorId: string;
  userId: string;
} | null {
  if (!session) return null;
  const prefix = 'mcp-token:';
  if (session.session?.id.startsWith(prefix)) {
    return {
      actorType: 'token',
      actorId: session.session.id.slice(prefix.length),
      userId: session.user.id,
    };
  }
  return { actorType: 'user', actorId: session.user.id, userId: session.user.id };
}
