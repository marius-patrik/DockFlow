import { asc, eq } from 'drizzle-orm';
import { user } from '../../db/auth-schema';
import type { Session } from '../auth';
import { requireDb } from '../procedure';

/**
 * Headless MCP auth: `Authorization: Bearer <DOCKFLOW_MCP_TOKEN>` acts
 * as the owner account (stored owner role; bootstrap fallback
 * configured owner email, else first registered user). Unset token =
 * bearer auth disabled; browser session cookie remains the human path.
 */
export async function ownerSessionForBearer(request: Request): Promise<Session | null> {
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
    return {
      user: row,
      session: {
        id: 'mcp-bearer',
        userId: row.id,
        token: '',
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        createdAt: new Date(),
        updatedAt: new Date(),
        ipAddress: null,
        userAgent: 'dockflow-mcp',
      },
    } as unknown as Session;
  } catch {
    return null;
  }
}

export function mcpBearerConfigured(): boolean {
  return Boolean(process.env.DOCKFLOW_MCP_TOKEN);
}
