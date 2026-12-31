import { and, eq, gt, isNull } from 'drizzle-orm';
import { consumeInviteSignupGrant } from './consume-invite-signup-grant';
import { workspaceInvites, workspaceMembers, workspaces } from './db/workspace-schema';
import type { requireDb } from './require-db';
import { restoreInviteSignupGrant } from './restore-invite-signup-grant';
import { workspaceInviteRejection } from './workspace-invite-rejection';
import { setRlsInviteTokenHash, setRlsUserId } from './workspace-rls';
import { writeAuditAndOutbox } from './write-audit-and-outbox';

/**
 * Accept a claimed invite for a just-created account (PLAN row 92),
 * called from the Better Auth user-create after hook. Consumes the
 * single-use signup grant for the account email; with no grant this
 * is a no-op. The invite is re-validated and claimed atomically
 * (single-use update), membership is inserted at the invited role,
 * and the same audit/outbox event as `workspaces.acceptInvite` is
 * written. Returns the joined workspace id, or null when there was
 * no grant or the invite stopped being usable between claim and
 * sign-up — the account still exists, and the client surfaces the
 * exact invite error through the normal accept path. Fail-closed
 * parity with `workspaces.acceptInvite` (PLAN row 92): the atomic
 * claim re-checks expiry, and a deleted workspace refuses with the
 * claim and membership rolled back, so the token is not burned. A
 * transient transaction failure restores the consumed grant (same
 * expiry) before rethrowing, for the same reason.
 */

/** Internal rollback signal: the inviting workspace is deleted/gone. */
class InviteWorkspaceGoneError extends Error {}

export async function acceptInviteForNewUser(
  db: ReturnType<typeof requireDb>,
  newUser: { id: string; email: string },
): Promise<string | null> {
  const grant = consumeInviteSignupGrant(newUser.email);
  if (!grant) return null;
  try {
    return await db.transaction(async (tx) => {
      await setRlsUserId(tx, newUser.id);
      await setRlsInviteTokenHash(tx, grant.tokenHash);
      const [invite] = await tx
        .select()
        .from(workspaceInvites)
        .where(eq(workspaceInvites.tokenHash, grant.tokenHash))
        .limit(1);
      if (!invite || workspaceInviteRejection(invite, newUser.email)) return null;
      const [claimed] = await tx
        .update(workspaceInvites)
        .set({ acceptedAt: new Date(), acceptedBy: newUser.id })
        .where(
          and(
            eq(workspaceInvites.id, invite.id),
            isNull(workspaceInvites.acceptedAt),
            isNull(workspaceInvites.revokedAt),
            // Expiry re-checked in the atomic claim itself, not only
            // in the read above: an invite expiring between the two
            // must not be claimable.
            gt(workspaceInvites.expiresAt, new Date()),
          ),
        )
        .returning({ id: workspaceInvites.id });
      if (!claimed) return null;
      await tx.insert(workspaceMembers).values({
        workspaceId: invite.workspaceId,
        userId: newUser.id,
        role: invite.role,
      });
      const [workspace] = await tx
        .select({ id: workspaces.id })
        .from(workspaces)
        .where(and(eq(workspaces.id, invite.workspaceId), isNull(workspaces.deletedAt)))
        .limit(1);
      if (!workspace) {
        // Deleted/gone workspace: throwing rolls the claim and the
        // membership back, so the invite is not burned and the new
        // account does not join a dead workspace. The post-join
        // select is what makes this decidable under RLS (a
        // non-member cannot see the row before joining, deleted or
        // not).
        throw new InviteWorkspaceGoneError('Workspace not found');
      }
      await writeAuditAndOutbox(tx, {
        userId: newUser.id,
        actorType: 'user',
        actorId: newUser.id,
        action: 'workspace.invite.accepted',
        entityType: 'workspace_invite',
        entityId: invite.id,
        metadata: { workspaceId: invite.workspaceId, role: invite.role, via: 'signup' },
        topic: 'workspace.member.changed',
        payload: { workspaceId: invite.workspaceId, change: 'invite-accepted' },
      });
      return invite.workspaceId;
    });
  } catch (error) {
    if (error instanceof InviteWorkspaceGoneError) return null;
    restoreInviteSignupGrant(grant);
    throw error;
  }
}
