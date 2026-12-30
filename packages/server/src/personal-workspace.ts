import { workspaceMembers, workspaces } from '@dockflow/client/db/workspace-schema';
import { and, eq, isNull } from 'drizzle-orm';
import type { requireDb } from './require-db';
import { setRlsUserId } from './workspace-rls';

/**
 * Personal workspace ensure (DB slice 5, PLAN row 27): every account
 * owns exactly one `kind='personal'` workspace — the tenant unit the
 * workspace_id backfill points existing rows at and new dual-writing
 * writers stamp. The migration/`db:push` backfill creates it for
 * existing accounts; this runtime ensure covers accounts created
 * after the backfill and is idempotent under races (partial unique
 * index `workspaces_personal_owner_idx` + re-select on conflict).
 * The id is immutable once created, so it is memoized per process:
 * settings cache keys carry the workspace segment (§17) without a
 * database round-trip per read.
 */

type Db = ReturnType<typeof requireDb>;

const memo = new Map<string, string>();

export async function ensurePersonalWorkspaceId(db: Db, userId: string): Promise<string> {
  const cached = memo.get(userId);
  if (cached) return cached;
  const id = await db.transaction(async (tx) => {
    await setRlsUserId(tx, userId);
    const selectPersonal = async (): Promise<string | null> => {
      const [row] = await tx
        .select({ id: workspaces.id })
        .from(workspaces)
        .where(
          and(
            eq(workspaces.ownerId, userId),
            eq(workspaces.kind, 'personal'),
            isNull(workspaces.deletedAt),
          ),
        )
        .limit(1);
      return row?.id ?? null;
    };
    const existing = await selectPersonal();
    if (existing) return existing;
    // Slug `personal` unless the account already used it for a shared
    // workspace; then a suffixed slug. Whichever path (SQL backfill
    // or this ensure) creates the row first, the other finds it.
    const [slugTaken] = await tx
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(
        and(
          eq(workspaces.ownerId, userId),
          eq(workspaces.slug, 'personal'),
          // Live-only (§11): a soft-deleted 'personal' slug is free.
          isNull(workspaces.deletedAt),
        ),
      )
      .limit(1);
    const slug = slugTaken
      ? `personal-${userId.length.toString(36)}${slugTaken.id.slice(0, 6)}`
      : 'personal';
    const [created] = await tx
      .insert(workspaces)
      .values({ ownerId: userId, name: 'Personal', slug, kind: 'personal' })
      .onConflictDoNothing()
      .returning({ id: workspaces.id });
    const workspaceId = created?.id ?? (await selectPersonal());
    if (!workspaceId) throw new Error('personal workspace ensure failed');
    await tx
      .insert(workspaceMembers)
      .values({ workspaceId, userId, role: 'owner' })
      .onConflictDoNothing();
    return workspaceId;
  });
  memo.set(userId, id);
  return id;
}
