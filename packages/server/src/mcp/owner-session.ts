import { user } from '@dockflow/client/db/auth-schema';
import { mcpTokens } from '@dockflow/client/db/mcp-token-schema';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { Session } from '../auth';
import { requireDb } from '../procedure';
import { hashMcpToken, mcpTokenFromHeader } from './token-secret';

type UserRow = typeof user.$inferSelect;

function bearerSession(row: UserRow, sessionId: string, mcpScopes?: unknown): Session {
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
    ...(mcpScopes === undefined ? {} : { mcpScopes }),
  } as unknown as Session;
}

/**
 * Per-user MCP token (`dfmcp_…`): acts as its owning account only.
 * Lookup is by SHA-256 hash; revoked or expired tokens fail closed.
 */
async function userSessionForToken(request: Request): Promise<Session | null> {
  const secret = mcpTokenFromHeader(request.headers.get('authorization'));
  if (!secret) return null;
  const db = requireDb();
  const [token] = await db
    .select()
    .from(mcpTokens)
    .where(and(eq(mcpTokens.tokenHash, hashMcpToken(secret)), isNull(mcpTokens.revokedAt)))
    .limit(1);
  if (!token) return null;
  if (token.expiresAt && token.expiresAt.getTime() <= Date.now()) return null;
  const [row] = await db.select().from(user).where(eq(user.id, token.userId)).limit(1);
  if (!row) return null;
  await db.update(mcpTokens).set({ lastUsedAt: new Date() }).where(eq(mcpTokens.id, token.id));
  return bearerSession(row, `mcp-token:${token.id}`, token.scopes);
}

/**
 * Headless MCP auth: `Authorization: Bearer <DOCKFLOW_MCP_TOKEN>` acts
 * as the owner account (stored owner role; bootstrap fallback
 * configured owner email, else first registered user). Unset token =
 * bearer auth disabled; browser session cookie remains the human path.
 * Headless MCP auth. A per-user `dfmcp_…` token acts as its owning
 * account. The legacy operator token
 * `Authorization: Bearer <DOCKFLOW_MCP_TOKEN>` acts as the owner
 * account (same rule as the Assistant bridge: ASSISTANT_BRIDGE_EMAIL,
 * else first registered user). Browser session cookie remains the
 * human path.
 */
export async function ownerSessionForBearer(request: Request): Promise<Session | null> {
  try {
    const perUser = await userSessionForToken(request);
    if (perUser) return perUser;
  } catch (error) {
    ignoreCaughtError(
      'owner session for bearer in owner session',
      error,
      'unresolvable session fails closed as unauthenticated',
    );
    return null;
  }
  const token = process.env.DOCKFLOW_MCP_TOKEN;
  if (!token) return null;
  const header = request.headers.get('authorization') ?? '';
  if (header !== `Bearer ${token}`) return null;
  try {
    const db = requireDb();
    const configured = (
      process.env.DOCKFLOW_OWNER_EMAIL ??
      process.env.ASSISTANT_BRIDGE_EMAIL ??
      process.env.PERCY_BRIDGE_EMAIL
    )
      ?.trim()
      .toLowerCase();
    const [storedOwner] = await db
      .select()
      .from(user)
      .where(eq(user.role, 'owner'))
      .orderBy(asc(user.createdAt), asc(user.email))
      .limit(1);
    const [row] = storedOwner
      ? [storedOwner]
      : configured
        ? await db.select().from(user).where(eq(user.email, configured)).limit(1)
        : await db.select().from(user).orderBy(asc(user.createdAt), asc(user.email)).limit(1);
    if (!row) return null;
    return bearerSession(row, 'mcp-bearer');
  } catch (error) {
    ignoreCaughtError(
      'owner session for bearer in owner session',
      error,
      'optional status query; the fallback reports unknown',
    );
    return null;
  }
}

export function mcpBearerConfigured(): boolean {
  return Boolean(process.env.DOCKFLOW_MCP_TOKEN);
}
